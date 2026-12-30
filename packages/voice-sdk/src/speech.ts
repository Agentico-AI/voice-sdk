import { cleanTranscript, speakableText, splitForSpeech } from "./text";
import { MicListener } from "./vad";
import { recordingToWav } from "./audio";

/**
 * Ears (speech to text) and voice (text to speech). Two kinds of each:
 *   gateway: the developer's own /api/voice routes (AI SDK + AI Gateway)
 *   browser: Web Speech API and speechSynthesis, free and keyless
 * The orchestrator switches gateway to browser when the provider fails.
 */

function replyId(): string {
  const c = (globalThis as { crypto?: Crypto }).crypto;
  return c?.randomUUID ? c.randomUUID() : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}

export class SpeechFailure extends Error {
  constructor(
    message: string,
    readonly code: "unsupported" | "denied" | "provider" | "network" | "no_speech",
  ) {
    super(message);
  }
}

export interface EarHandlers {
  onText: (text: string) => void;
  onInterim?: (text: string) => void;
  onSpeechStart?: () => void;
  onBargeIn?: () => void;
  onLevel?: (level: number) => void;
  onError: (error: SpeechFailure) => void;
  onTranscribing?: () => void;
  /** Local speech is downloading its model: 0 to 1, or undefined when the size isn't known yet. */
  onLoading?: (progress: number | undefined) => void;
  onReady?: () => void;
  /** The recording as 16 kHz WAV, given only when the app turned on `record` (for debugging). */
  onAudio?: (wav: Blob) => void;
}

export interface Ear {
  readonly kind: "gateway" | "browser" | "local";
  open(): Promise<void>;
  close(): void;
  /** Wait for the next thing the user says. */
  listen(): void;
  /** A reply is playing. Gateway ears keep listening for barge-in; browser ears pause. */
  speaking(): void;
  pause(): void;
  /** Push-to-talk: stop listening now and turn what was heard into text. */
  finish(): void;
  /** Switch between push-to-talk (true) and hands-free end-of-turn detection (false). */
  setManual?(manual: boolean): void;
}

export interface Voice {
  readonly kind: "gateway" | "browser";
  /** Resolves true when it finished, false when cancelled. Throws SpeechFailure on provider errors. */
  speak(text: string): Promise<boolean>;
  cancel(): void;
  /** Call from a click so phones allow audio later. */
  unlock(): void;
}

type SpeechRecognitionCtor = new () => {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  processLocally?: boolean;
  onresult: ((e: { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  onspeechstart: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
};

function recognitionCtor(): SpeechRecognitionCtor | undefined {
  if (typeof window === "undefined") return undefined;
  const w = window as unknown as { SpeechRecognition?: SpeechRecognitionCtor; webkitSpeechRecognition?: SpeechRecognitionCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition;
}

export function browserSpeechSupport(): { stt: boolean; tts: boolean } {
  return { stt: !!recognitionCtor(), tts: typeof window !== "undefined" && "speechSynthesis" in window };
}

/** Web Speech recognition. On Chrome the audio goes to Google's servers unless on-device is available. */
export class BrowserEar implements Ear {
  readonly kind = "browser" as const;
  private rec?: InstanceType<SpeechRecognitionCtor>;
  private active = false;
  private paused = true;

  constructor(
    private readonly handlers: EarHandlers,
    private readonly lang = "en-AU",
  ) {}

  async open(): Promise<void> {
    const Ctor = recognitionCtor();
    if (!Ctor) throw new SpeechFailure("This browser has no speech recognition. Type instead, or use Chrome, Edge or Safari.", "unsupported");
    const rec = new Ctor();
    rec.lang = this.lang;
    rec.continuous = false;
    rec.interimResults = true;
    rec.maxAlternatives = 1;
    // Chrome 139+: keep audio on the device when a local model is installed.
    if ("processLocally" in rec) rec.processLocally = true;
    rec.onspeechstart = () => this.handlers.onSpeechStart?.();
    rec.onresult = (e) => {
      let interim = "";
      if (!this.active) return; // closed: drop late results
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i]!;
        const text = r[0].transcript;
        if (r.isFinal) {
          const t = cleanTranscript(text);
          if (t) {
            this.paused = true; // wait for the orchestrator to listen again
            this.handlers.onText(t);
          }
        } else interim += text;
      }
      if (interim) this.handlers.onInterim?.(interim);
    };
    rec.onerror = (e) => {
      if (e.error === "no-speech" || e.error === "aborted") return;
      if (e.error === "not-allowed" || e.error === "service-not-allowed") {
        this.active = false;
        this.handlers.onError(new SpeechFailure("Microphone access was blocked. Allow it in the site settings.", "denied"));
        return;
      }
      if (e.error === "language-not-supported" && rec.processLocally) {
        rec.processLocally = false; // no local model: fall back to the server recogniser
        return;
      }
      this.handlers.onError(new SpeechFailure(`Speech recognition stopped (${e.error}).`, e.error === "network" ? "network" : "provider"));
    };
    rec.onend = () => {
      // Recognition ends after each phrase or a silence; keep it going while listening.
      if (this.active && !this.paused) {
        try {
          rec.start();
        } catch {
          /* already started */
        }
      }
    };
    this.rec = rec;
    this.active = true;
  }

  close(): void {
    this.active = false;
    this.paused = true;
    try {
      this.rec?.abort();
    } catch {
      /* not started */
    }
    this.rec = undefined;
  }

  listen(): void {
    if (!this.rec || !this.active) return;
    this.paused = false;
    try {
      this.rec.start();
    } catch {
      /* already listening */
    }
  }

  speaking(): void {
    this.pause(); // browser recognition would hear the reply itself
  }

  pause(): void {
    this.paused = true;
    try {
      this.rec?.stop();
    } catch {
      /* not started */
    }
  }

  finish(): void {
    this.pause(); // stop() still delivers the final result
  }
}

/** Mic level end-of-turn detection, then the developer's /transcribe route. */
export class GatewayEar implements Ear {
  readonly kind = "gateway" as const;
  private mic: MicListener;
  private closed = false;
  private inflight = new Set<AbortController>();
  /** Words to send as speech hints with each recording (x-voice-keywords). */
  keywords?: () => string[];

  constructor(
    private readonly endpoint: string,
    private readonly handlers: EarHandlers,
    private readonly fetchImpl: typeof fetch = (...a) => fetch(...a),
    manual = false,
    /** "wav" (default): convert to 16 kHz mono WAV before upload. "original": send what the browser recorded. */
    private readonly format: "wav" | "original" = "wav",
  ) {
    this.mic = new MicListener(
      {
      onUtterance: (blob) => void this.transcribe(blob),
      onSpeechStart: () => handlers.onSpeechStart?.(),
      onBargeIn: () => handlers.onBargeIn?.(),
      onLevel: (l) => handlers.onLevel?.(l),
      },
      manual,
    );
  }

  async open(): Promise<void> {
    if (!MicListener.supported()) throw new SpeechFailure("This browser can't record audio.", "unsupported");
    try {
      await this.mic.open();
    } catch {
      throw new SpeechFailure("Couldn't use the microphone. Allow it in the site settings, then try again.", "denied");
    }
  }

  close(): void {
    this.closed = true;
    this.inflight.forEach((c) => c.abort());
    this.inflight.clear();
    this.mic.close();
  }

  listen(): void {
    this.mic.listen();
  }

  speaking(): void {
    this.mic.speaking();
  }

  pause(): void {
    this.mic.pause();
  }

  finish(): void {
    this.mic.finish();
  }

  setManual(manual: boolean): void {
    this.mic.pause();
    this.mic.manual = manual;
  }

  private async transcribe(blob: Blob): Promise<void> {
    if (this.closed) return;
    this.handlers.onTranscribing?.();
    const ctrl = new AbortController();
    this.inflight.add(ctrl);
    try {
      // Some speech models only take WAV; if converting fails, send the recording as it is.
      const audio = this.format === "wav" ? await recordingToWav(blob).catch(() => blob) : blob;
      if (this.closed || ctrl.signal.aborted) return;
      this.handlers.onAudio?.(audio);
      const headers: Record<string, string> = { "content-type": audio.type || "audio/webm" };
      const words = this.keywords?.() ?? [];
      if (words.length) headers["x-voice-keywords"] = encodeURIComponent(JSON.stringify(words));
      const res = await this.fetchImpl(`${this.endpoint}/transcribe`, { method: "POST", headers, body: audio, signal: ctrl.signal });
      const data = (await res.json().catch(() => ({}))) as { text?: string; error?: string };
      if (this.closed || ctrl.signal.aborted) return; // Stop was pressed while it was transcribing
      if (res.status === 422) {
        this.handlers.onError(new SpeechFailure(data.error ?? "Didn't catch that.", "no_speech"));
        return;
      }
      if (!res.ok || !data.text) throw new SpeechFailure(data.error ?? "Couldn't turn that into text.", "provider");
      this.handlers.onText(cleanTranscript(data.text));
    } catch (e) {
      if (this.closed || ctrl.signal.aborted) return;
      this.handlers.onError(e instanceof SpeechFailure ? e : new SpeechFailure("Couldn't reach the speech service.", "network"));
    } finally {
      this.inflight.delete(ctrl);
    }
  }
}

export class BrowserVoice implements Voice {
  readonly kind = "browser" as const;
  private token = 0;

  constructor(private readonly lang = "en-AU") {}

  unlock(): void {
    // speechSynthesis needs no unlock on desktop; iOS wants the first utterance from a tap.
    try {
      const u = new SpeechSynthesisUtterance("");
      window.speechSynthesis.speak(u);
    } catch {
      /* unsupported */
    }
  }

  private pickVoice(): SpeechSynthesisVoice | undefined {
    const available = window.speechSynthesis.getVoices();
    const lang = this.lang.toLowerCase();
    return (
      available.find((v) => v.lang.toLowerCase() === lang && v.localService) ??
      available.find((v) => v.lang.toLowerCase() === lang) ??
      available.find((v) => v.lang.toLowerCase().startsWith(lang.slice(0, 2)) && v.localService) ??
      undefined
    );
  }

  async speak(text: string): Promise<boolean> {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return true;
    const token = ++this.token;
    const synth = window.speechSynthesis;
    synth.cancel();
    const voice = this.pickVoice();
    for (const chunk of splitForSpeech(speakableText(text))) {
      if (token !== this.token) return false;
      await new Promise<void>((resolve) => {
        // Some browsers never fire onend (no voice installed, headless, a Chrome bug), so cap the wait.
        const cap = setTimeout(resolve, 2000 + chunk.length * 90);
        const finish = () => {
          clearTimeout(cap);
          resolve();
        };
        const u = new SpeechSynthesisUtterance(chunk);
        u.lang = this.lang;
        if (voice) u.voice = voice;
        u.onend = finish;
        u.onerror = finish;
        synth.speak(u);
      });
    }
    return token === this.token;
  }

  cancel(): void {
    this.token++;
    if (typeof window !== "undefined" && "speechSynthesis" in window) window.speechSynthesis.cancel();
  }
}

// A tiny silent WAV, played once from a tap so phones let us play replies later.
const SILENCE = "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQAAAAA=";

export class GatewayVoice implements Voice {
  readonly kind = "gateway" as const;
  private token = 0;
  private el?: HTMLAudioElement;
  private settle?: () => void;

  constructor(
    private readonly endpoint: string,
    private readonly fetchImpl: typeof fetch = (...a) => fetch(...a),
  ) {}

  private audio(): HTMLAudioElement {
    return this.el ?? (this.el = new Audio());
  }

  unlock(): void {
    const el = this.audio();
    el.src = SILENCE;
    void el.play().catch(() => undefined);
  }

  async speak(text: string): Promise<boolean> {
    const token = ++this.token;
    const el = this.audio();
    const chunks = splitForSpeech(speakableText(text));
    if (!chunks.length) return true;
    // Every chunk of one reply carries the same reply id, so the server can reserve once per reply.
    const reply = replyId();
    let n = 0;
    const load = (chunk: string) =>
      this.fetchImpl(`${this.endpoint}/speak`, { method: "POST", headers: { "content-type": "application/json", "x-voice-reply": reply, "x-voice-chunk": `${n++}/${chunks.length}` }, body: JSON.stringify({ text: chunk }) }).then(async (res) => {
        if (!res.ok) throw new SpeechFailure(((await res.json().catch(() => ({}))) as { error?: string }).error ?? "Couldn't read that out.", "provider");
        return URL.createObjectURL(await res.blob());
      });
    let next = load(chunks[0]!);
    for (let i = 0; i < chunks.length; i++) {
      let url: string;
      try {
        url = await next;
      } catch (e) {
        if (token !== this.token) return false;
        throw e instanceof SpeechFailure ? e : new SpeechFailure("Couldn't reach the speech service.", "network");
      }
      if (token !== this.token) {
        URL.revokeObjectURL(url);
        return false;
      }
      if (i + 1 < chunks.length) {
        next = load(chunks[i + 1]!);
        const mine = token;
        // If cancelled before it's used, free the prefetched audio.
        next.then((u) => (mine !== this.token ? URL.revokeObjectURL(u) : undefined), () => undefined);
      }
      el.src = url;
      try {
        await new Promise<void>((resolve, reject) => {
          // cancel() settles this too, so a stopped reply never leaves run() waiting.
          this.settle = resolve;
          el.onended = () => resolve();
          el.onerror = () => reject(new SpeechFailure("Couldn't play the audio.", "provider"));
          el.play().catch(reject);
        });
      } finally {
        this.settle = undefined;
        URL.revokeObjectURL(url);
      }
      if (token !== this.token) return false;
    }
    return true;
  }

  cancel(): void {
    this.token++;
    this.settle?.();
    this.settle = undefined;
    const el = this.el;
    if (el) {
      el.pause();
      el.removeAttribute("src");
      el.load();
    }
  }
}

/** A voice that tries the gateway first and drops to the browser voice for good after a failure. */
export class FallbackVoice implements Voice {
  private failed = false;

  constructor(
    private readonly primary: Voice,
    private readonly backup: Voice,
    private readonly onFallback: (reason: string) => void,
  ) {}

  get kind() {
    return this.failed ? this.backup.kind : this.primary.kind;
  }

  unlock(): void {
    this.primary.unlock();
    this.backup.unlock();
  }

  async speak(text: string): Promise<boolean> {
    if (!this.failed) {
      try {
        return await this.primary.speak(text);
      } catch (e) {
        this.failed = true;
        this.onFallback(e instanceof Error ? e.message : "speech failed");
      }
    }
    return this.backup.speak(text);
  }

  cancel(): void {
    this.primary.cancel();
    this.backup.cancel();
  }
}
