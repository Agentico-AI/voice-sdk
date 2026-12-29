/**
 * Hands-free listening from the mic level: works out when someone has started and finished
 * talking (about a second of quiet), and notices talking over a reply (barge-in).
 */

export const VAD_DEFAULTS = {
  frameMs: 50,
  speechStartFrames: 3, // 150 ms of voice starts an utterance
  endOfTurnMs: 1100, // this much quiet after speech ends the turn
  minUtteranceMs: 400,
  maxUtteranceMs: 30_000,
  idleRestartMs: 20_000, // keep silent recordings small
  bargeInFrames: 6, // about 300 ms of loud voice interrupts a reply
  bargeRollMs: 2_000, // while a reply plays, keep a fresh recording so the first words survive
};

export type VadPhase = "listening" | "hearing" | "speaking" | "paused";

export interface VadState {
  floor: number;
  voiced: number;
  loud: number;
  speechStart: number;
  lastVoice: number;
}

export type VadEvent =
  | { type: "start" } // speech began
  | { type: "end"; spokeMs: number } // speech ended, send it
  | { type: "noise" } // too short to be speech, discard
  | { type: "restart" } // long silence, start a fresh recording
  | { type: "roll" } // while speaking: refresh the rolling recording
  | { type: "barge" }; // talked over the reply

/** Pure decision step, so it can be unit tested without a microphone. */
export function vadStep(
  phase: VadPhase,
  rms: number,
  now: number,
  v: VadState,
  recordingStartedAt: number | undefined,
  cfg = VAD_DEFAULTS,
): { events: VadEvent[]; level: number } {
  const threshold = Math.min(0.2, Math.max(0.02, v.floor * 3 + 0.008));
  const level = Math.min(1, rms / (threshold * 3));
  const events: VadEvent[] = [];
  if (phase === "listening") {
    if (rms < threshold) v.floor = v.floor * 0.96 + rms * 0.04;
    v.voiced = rms > threshold ? v.voiced + 1 : 0;
    if (v.voiced >= cfg.speechStartFrames) {
      v.speechStart = now - cfg.speechStartFrames * cfg.frameMs;
      v.lastVoice = now;
      events.push({ type: "start" });
    } else if (recordingStartedAt !== undefined && now - recordingStartedAt > cfg.idleRestartMs) {
      events.push({ type: "restart" });
    }
  } else if (phase === "hearing") {
    if (rms > threshold) v.lastVoice = now;
    const quietFor = now - v.lastVoice;
    const spoke = v.lastVoice - v.speechStart;
    if (quietFor > cfg.endOfTurnMs || now - v.speechStart > cfg.maxUtteranceMs) {
      events.push(spoke < cfg.minUtteranceMs ? { type: "noise" } : { type: "end", spokeMs: spoke });
    }
  } else if (phase === "speaking") {
    if (recordingStartedAt === undefined || now - recordingStartedAt > cfg.bargeRollMs) events.push({ type: "roll" });
    // Leaky count: speech dips between syllables, so don't demand unbroken loudness.
    v.loud = rms > Math.max(threshold * 2.5, 0.05) ? v.loud + 1 : Math.max(0, v.loud - 0.5);
    if (v.loud >= cfg.bargeInFrames) {
      v.loud = 0;
      v.speechStart = now - cfg.bargeInFrames * cfg.frameMs;
      v.lastVoice = now;
      events.push({ type: "barge" });
    }
  }
  return { events, level };
}

export function freshVad(): VadState {
  return { floor: 0.01, voiced: 0, loud: 0, speechStart: 0, lastVoice: 0 };
}

function pickMimeType(): string | undefined {
  if (typeof MediaRecorder === "undefined") return undefined;
  for (const type of ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus"]) {
    if (MediaRecorder.isTypeSupported(type)) return type;
  }
  return undefined;
}

export interface MicListenerHandlers {
  onUtterance: (audio: Blob) => void;
  onSpeechStart?: () => void;
  onBargeIn?: () => void;
  onLevel?: (level: number) => void;
}

/** Records with MediaRecorder and cuts turns with vadStep. One instance per open mic. */
export class MicListener {
  private stream?: MediaStream;
  private ctx?: AudioContext;
  private analyser?: AnalyserNode;
  private buf?: Float32Array<ArrayBuffer>;
  private timer?: ReturnType<typeof setInterval>;
  private rec?: { recorder: MediaRecorder; chunks: Blob[]; startedAt: number; discard: boolean };
  private vad = freshVad();
  phase: VadPhase = "paused";

  /** manual: push-to-talk. No end-of-turn detection; the caller holds and releases. */
  constructor(
    private readonly handlers: MicListenerHandlers,
    private readonly manual = false,
  ) {}

  static supported(): boolean {
    return typeof navigator !== "undefined" && !!navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== "undefined";
  }

  async open(): Promise<void> {
    this.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    const ctx = new AudioContext();
    await ctx.resume();
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 1024;
    ctx.createMediaStreamSource(this.stream).connect(analyser);
    this.ctx = ctx;
    this.analyser = analyser;
    this.buf = new Float32Array(new ArrayBuffer(analyser.fftSize * 4));
    this.vad = freshVad();
    this.timer = setInterval(() => this.tick(), VAD_DEFAULTS.frameMs);
  }

  close(): void {
    this.stopRecording(true);
    if (this.timer) clearInterval(this.timer);
    this.timer = undefined;
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = undefined;
    void this.ctx?.close().catch(() => undefined);
    this.ctx = undefined;
    this.phase = "paused";
    this.handlers.onLevel?.(0);
  }

  get isOpen(): boolean {
    return !!this.stream;
  }

  /** Push-to-talk: the key is down, record everything until finish(). */
  hold(): void {
    this.stopRecording(true);
    this.phase = "hearing";
    this.startRecording();
  }

  /** Push-to-talk: the key is up, send what was recorded. */
  finish(): void {
    if (!this.rec) return;
    this.phase = "paused";
    this.stopRecording(false);
  }

  /** Start waiting for the next turn. */
  listen(): void {
    if (this.manual) return this.hold();
    this.stopRecording(true);
    this.vad.voiced = 0;
    this.vad.speechStart = 0;
    this.phase = "listening";
    this.startRecording();
  }

  /** A reply is playing: keep a rolling recording so talking over it keeps its first words. */
  speaking(): void {
    if (this.manual) return this.pause();
    this.phase = "speaking";
    this.vad.loud = 0;
  }

  pause(): void {
    this.stopRecording(true);
    this.phase = "paused";
  }

  private startRecording(): void {
    if (!this.stream) return;
    const mimeType = pickMimeType();
    const recorder = new MediaRecorder(this.stream, mimeType ? { mimeType } : undefined);
    const state = { recorder, chunks: [] as Blob[], startedAt: Date.now(), discard: false };
    recorder.ondataavailable = (e) => {
      if (e.data.size > 0) state.chunks.push(e.data);
    };
    recorder.onstop = () => {
      if (state.discard) return;
      const type = (recorder.mimeType || mimeType || "audio/webm").split(";")[0]!;
      this.handlers.onUtterance(new Blob(state.chunks, { type }));
    };
    this.rec = state;
    recorder.start();
  }

  private stopRecording(discard: boolean): void {
    const r = this.rec;
    this.rec = undefined;
    if (!r) return;
    r.discard = discard;
    if (r.recorder.state !== "inactive") r.recorder.stop();
  }

  private tick(): void {
    if (!this.analyser || !this.buf) return;
    this.analyser.getFloatTimeDomainData(this.buf);
    let sum = 0;
    for (const v of this.buf) sum += v * v;
    const rms = Math.sqrt(sum / this.buf.length);
    if (this.phase === "paused") {
      this.handlers.onLevel?.(0);
      return;
    }
    if (this.manual) {
      this.handlers.onLevel?.(Math.min(1, rms * 12));
      return;
    }
    const { events, level } = vadStep(this.phase, rms, Date.now(), this.vad, this.rec?.startedAt);
    this.handlers.onLevel?.(this.phase === "speaking" ? 0 : level);
    for (const e of events) {
      if (e.type === "start") {
        this.phase = "hearing";
        this.handlers.onSpeechStart?.();
      } else if (e.type === "restart" || e.type === "noise") {
        this.listen();
      } else if (e.type === "end") {
        this.phase = "paused";
        this.stopRecording(false);
      } else if (e.type === "roll") {
        this.stopRecording(true);
        this.startRecording();
      } else if (e.type === "barge") {
        this.phase = "hearing"; // carry on with the rolling recording
        this.handlers.onBargeIn?.();
      }
    }
  }
}
