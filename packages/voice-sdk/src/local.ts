/**
 * Local speech: Moonshine speech-to-text running in the browser, in a worker. No server, no keys,
 * and audio never leaves the machine. The model downloads once on first use and is cached.
 */
import { encodeWav, recordingToSamples } from "./audio";
import { SpeechFailure, type Ear, type EarHandlers } from "./speech";
import { cleanTranscript } from "./text";
import { MicListener } from "./vad";

/** transformers.js, pinned. Apps can self-host it with local.transformersUrl. */
export const TRANSFORMERS_URL = "https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2";

const MODELS: Record<string, string> = {
  "moonshine-base": "onnx-community/moonshine-base-ONNX",
  "moonshine-tiny": "onnx-community/moonshine-tiny-ONNX",
};

export interface LocalSpeechOptions {
  /** "moonshine-base" (default, more accurate) or "moonshine-tiny" (smaller download), or a Hugging Face model id. */
  model?: string;
  /** Pin the model's Hugging Face revision (a commit hash or tag). Default "main". */
  revision?: string;
  /** "auto" (default) uses the GPU when it can, else the CPU. */
  device?: "auto" | "webgpu" | "wasm";
  /** Where to load transformers.js from. Default: a pinned jsDelivr URL. */
  transformersUrl?: string;
  /** Make the worker yourself, e.g. () => new Worker(new URL("@agentico-ai/voice-sdk/local-worker", import.meta.url), { type: "module" }). */
  worker?: () => Worker;
}

/** Can this browser run local speech? */
export function localSpeechSupport(): boolean {
  return typeof Worker !== "undefined" && typeof WebAssembly !== "undefined" && typeof (globalThis as { OfflineAudioContext?: unknown }).OfflineAudioContext !== "undefined" && MicListener.supported();
}

let assetBase: string | undefined;
/** The script tag build calls this with its own URL, so the worker file can be found next to it. */
export function setAssetBase(url: string | undefined): void {
  assetBase = url;
}

function defaultWorker(): Worker {
  let url: URL;
  try {
    url = new URL("./local-worker.js", import.meta.url);
  } catch {
    if (!assetBase) throw new SpeechFailure("Local speech can't find its worker. Pass local.worker.", "unsupported");
    url = new URL("./local-worker.js", assetBase);
  }
  // Some bundlers (Turbopack) hand back a root-relative path here: resolve it against the page.
  if (typeof location !== "undefined") url = new URL(String(url.href ?? url), location.href);
  // A worker must come from the page's own origin. From a CDN, start it through a tiny module that imports it.
  if (typeof location !== "undefined" && url.origin !== location.origin) {
    const blob = new Blob([`import ${JSON.stringify(url.href)};`], { type: "text/javascript" });
    return new Worker(URL.createObjectURL(blob), { type: "module" });
  }
  return new Worker(url, { type: "module" });
}

export interface Transcriber {
  /** Starts loading if it hasn't, and resolves once ready. */
  ready(onProgress?: (p: number | undefined) => void): Promise<void>;
  transcribe(samples: Float32Array): Promise<string>;
  close(): void;
}

/** Moonshine in a worker. One per page: the model loads once and every voice instance shares it. */
class MoonshineWorker implements Transcriber {
  private worker?: Worker;
  private loading?: Promise<void>;
  private next = 0;
  private waiting = new Map<number, { resolve: (t: string) => void; reject: (e: Error) => void }>();
  private listeners = new Set<(p: number | undefined) => void>();
  private files = new Map<string, { loaded: number; total: number }>();

  constructor(private readonly options: LocalSpeechOptions) {}

  ready(onProgress?: (p: number | undefined) => void): Promise<void> {
    if (onProgress) this.listeners.add(onProgress);
    this.loading ??= new Promise<void>((resolve, reject) => {
      let worker: Worker;
      try {
        worker = (this.options.worker ?? defaultWorker)();
      } catch (e) {
        reject(e instanceof SpeechFailure ? e : new SpeechFailure("This browser can't run local speech.", "unsupported"));
        return;
      }
      this.worker = worker;
      worker.onmessage = (e: MessageEvent) => {
        const m = e.data as { type: string; id?: number; text?: string; error?: string; message?: string; file?: string; loaded?: number; total?: number; status?: string };
        if (m.type === "progress") {
          if (m.file && typeof m.total === "number" && m.total > 0) this.files.set(m.file, { loaded: m.loaded ?? 0, total: m.total });
          let loaded = 0;
          let total = 0;
          for (const f of this.files.values()) (loaded += f.loaded), (total += f.total);
          const p = total ? Math.min(1, loaded / total) : undefined;
          this.listeners.forEach((l) => l(p));
        } else if (m.type === "ready") {
          this.listeners.clear();
          resolve();
        } else if (m.type === "error") {
          this.loading = undefined; // a later press can try again
          this.worker?.terminate();
          this.worker = undefined;
          reject(new SpeechFailure("Couldn't load local speech. Check the connection and try again.", "provider"));
        } else if (m.type === "result" && m.id != null) {
          const w = this.waiting.get(m.id);
          this.waiting.delete(m.id);
          if (!w) return;
          if (m.error) w.reject(new SpeechFailure("Couldn't turn that into text.", "provider"));
          else w.resolve(m.text ?? "");
        }
      };
      worker.onerror = () => {
        this.loading = undefined;
        reject(new SpeechFailure("Couldn't start local speech.", "unsupported"));
      };
      const model = MODELS[this.options.model ?? "moonshine-base"] ?? this.options.model ?? MODELS["moonshine-base"]!;
      worker.postMessage({ type: "load", lib: this.options.transformersUrl ?? TRANSFORMERS_URL, model, revision: this.options.revision, device: this.options.device ?? "auto" });
    });
    return this.loading;
  }

  async transcribe(samples: Float32Array): Promise<string> {
    await this.ready();
    const id = ++this.next;
    return new Promise<string>((resolve, reject) => {
      this.waiting.set(id, { resolve, reject });
      this.worker!.postMessage({ type: "transcribe", id, audio: samples }, [samples.buffer]);
    });
  }

  close(): void {
    // Kept alive on purpose: the model stays loaded for the next press. See closeLocalSpeech().
  }

  shutdown(): void {
    this.worker?.terminate();
    this.worker = undefined;
    this.loading = undefined;
    this.waiting.forEach((w) => w.reject(new SpeechFailure("Stopped.", "network")));
    this.waiting.clear();
  }
}

let shared: MoonshineWorker | undefined;
let sharedKey = "";
function sharedTranscriber(options: LocalSpeechOptions): MoonshineWorker {
  const key = JSON.stringify([options.model, options.revision, options.device, options.transformersUrl]);
  if (!shared || (key !== sharedKey && !options.worker)) {
    shared?.shutdown();
    shared = new MoonshineWorker(options);
    sharedKey = key;
  }
  return shared;
}

/** Free the model's memory (it otherwise stays loaded for the next press). */
export function closeLocalSpeech(): void {
  shared?.shutdown();
  shared = undefined;
}

/** Start downloading the model before the first press, e.g. once the user turns voice on. */
export function preloadLocalSpeech(options: LocalSpeechOptions = {}, onProgress?: (p: number | undefined) => void): Promise<void> {
  return sharedTranscriber(options).ready(onProgress);
}

/**
 * Cut long silence off both ends (keeping a little padding) and lift quiet recordings. Small speech
 * models do noticeably better on a tight clip than on one with seconds of silence around it.
 */
export function trimSilence(samples: Float32Array, rate = 16000): Float32Array {
  let peak = 0;
  for (let i = 0; i < samples.length; i++) peak = Math.max(peak, Math.abs(samples[i]!));
  if (peak < 0.005) return new Float32Array(0); // nothing but silence
  const floor = Math.max(0.01, peak * 0.08);
  const win = Math.round(rate * 0.02);
  const loud = (i: number) => {
    let sum = 0;
    for (let j = i; j < Math.min(samples.length, i + win); j++) sum += Math.abs(samples[j]!);
    return sum / win > floor;
  };
  let start = 0;
  while (start < samples.length && !loud(start)) start += win;
  let end = samples.length - win;
  while (end > start && !loud(end)) end -= win;
  const pad = Math.round(rate * 0.3);
  const out = samples.slice(Math.max(0, start - pad), Math.min(samples.length, end + win + pad));
  const gain = peak < 0.5 ? Math.min(4, 0.7 / peak) : 1;
  if (gain > 1) for (let i = 0; i < out.length; i++) out[i]! *= gain;
  return out;
}

export class LocalEar implements Ear {
  readonly kind = "local" as const;
  private mic: MicListener;
  private closed = false;
  private engine: Transcriber;
  private decode: (blob: Blob) => Promise<Float32Array>;

  constructor(
    private readonly handlers: EarHandlers,
    manual = false,
    options: LocalSpeechOptions = {},
    deps: { engine?: Transcriber; decode?: (blob: Blob) => Promise<Float32Array> } = {},
  ) {
    this.engine = deps.engine ?? sharedTranscriber(options);
    this.decode = deps.decode ?? recordingToSamples;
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
    if (!localSpeechSupport()) throw new SpeechFailure("This browser can't run local speech.", "unsupported");
    // Start the download alongside the mic prompt. A failure shows up on the first transcribe.
    this.engine.ready((p) => !this.closed && this.handlers.onLoading?.(p)).then(
      () => !this.closed && this.handlers.onReady?.(),
      () => undefined,
    );
    try {
      await this.mic.open();
    } catch {
      throw new SpeechFailure("Couldn't use the microphone. Allow it in the site settings, then try again.", "denied");
    }
  }

  close(): void {
    this.closed = true;
    this.mic.close();
    this.engine.close();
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

  /** @internal exposed for tests */
  async transcribe(blob: Blob): Promise<void> {
    if (this.closed) return;
    this.handlers.onTranscribing?.();
    try {
      const samples = trimSilence(await this.decode(blob));
      if (this.closed) return;
      if (this.handlers.onAudio) this.handlers.onAudio(encodeWav(samples));
      if (samples.length < 1600) {
        this.handlers.onError(new SpeechFailure("Didn't catch that.", "no_speech")); // under 0.1 s
        return;
      }
      const text = cleanTranscript(await this.engine.transcribe(samples));
      if (this.closed) return;
      if (!text) {
        this.handlers.onError(new SpeechFailure("Didn't catch that. Try again, a little closer to the mic.", "no_speech"));
        return;
      }
      this.handlers.onText(text);
    } catch (e) {
      if (this.closed) return;
      this.handlers.onError(e instanceof SpeechFailure ? e : new SpeechFailure("Couldn't turn that into text.", "provider"));
    }
  }
}
