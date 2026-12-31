/**
 * Local speech: Moonshine or Telegram's TinyASR speech-to-text running in the browser, in a worker.
 * No server, no keys, and audio never leaves the machine. The model downloads once on first use and
 * is cached.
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

/** TinyASR's language packs on Hugging Face (TelegramMessenger/TinyASR, Apache-2.0), pinned to this commit. */
export const TINYASR_REVISION = "0b8ad96c026b90e3d47e20fa2b3d7b0c87a68239";
/** TinyASR's WebAssembly build (github.com/dkaraush/tinyasr, Apache-2.0), pinned to this commit on jsDelivr. */
export const TINYASR_WASM_URL = "https://cdn.jsdelivr.net/gh/dkaraush/tinyasr@c2e03f26442ab2e4b9e14c3919a85eede2f86d84/web/";
/** One file per pack, named by its languages. */
const TINYASR_PACKS = ["en-ru-uk", "en-es-it-pt", "en-fa", "en-km", "am", "ar", "be", "bg-sr-hr-bs-sl-mk", "bn", "el", "fa", "fr-de", "gu-bn-pa-si-or-as", "he", "hi-mr-ur", "hu-fi-et", "id-ms", "ja", "ka-hy", "kk-ky", "ko", "ku", "lt-lv", "mn", "my", "nl-sv-no-da-is-af", "pl-cs-sk", "ro-sq", "ta-te-kn-ml", "tg", "th-lo", "tk", "tr-az", "tt-ba", "uz", "vi", "yue", "zh"];

/** The TinyASR pack for a language ("en", "en-AU", "fr"): its own pack if it has one, else the first that has it. */
export function tinyasrPack(language = "en"): { pack: string; lang: string } | undefined {
  const lang = language.toLowerCase().split(/[-_]/)[0]!;
  const pack = TINYASR_PACKS.find((p) => p === lang) ?? TINYASR_PACKS.find((p) => p.split("-").includes(lang));
  return pack ? { pack, lang } : undefined;
}

const isTinyasr = (model?: string) => model === "tinyasr";

export interface LocalSpeechOptions {
  /**
   * "moonshine-base" (default), "moonshine-tiny" (smaller download), "tinyasr" (Telegram's TinyASR:
   * the most accurate here, 75 languages, about 35 MB), or a Hugging Face id of a Moonshine-style model.
   */
  model?: string;
  /** TinyASR only: the language to listen for, e.g. "en" or "fr-FR". Default: the voice's lang, else "en". */
  language?: string;
  /** Pin the model's Hugging Face revision (a commit hash or tag). Default "main" (TinyASR: a pinned commit). */
  revision?: string;
  /** TinyASR only: a folder URL holding models/<pack>.tzf.gz and models/silero_vad.onnx.gz. Default: Hugging Face. */
  modelUrl?: string;
  /** TinyASR only: a folder URL holding tinyasr.wasm and tinyasr-relaxed.wasm. Default: a pinned jsDelivr URL. */
  wasmUrl?: string;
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

function defaultWorker(tinyasr: boolean): Worker {
  let url: URL;
  try {
    // Written out twice so bundlers can see both files.
    url = tinyasr ? new URL("./tinyasr-worker.js", import.meta.url) : new URL("./local-worker.js", import.meta.url);
  } catch {
    if (!assetBase) throw new SpeechFailure("Local speech can't find its worker. Pass local.worker.", "unsupported");
    url = new URL(tinyasr ? "./tinyasr-worker.js" : "./local-worker.js", assetBase);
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
  /** hints: words the app expects (on screen, in its commands). TinyASR uses them; Moonshine ignores them. */
  transcribe(samples: Float32Array, hints?: string[]): Promise<string>;
  close(): void;
}

/** What the worker is told to load. */
export function loadMessage(options: LocalSpeechOptions): Record<string, unknown> {
  if (isTinyasr(options.model)) {
    const { pack, lang } = tinyasrPack(options.language) ?? tinyasrPack("en")!;
    const base = options.modelUrl ?? `https://huggingface.co/TelegramMessenger/TinyASR/resolve/${options.revision ?? TINYASR_REVISION}/`;
    return { type: "load", model: new URL(`models/${pack}.tzf.gz`, base).href, vad: new URL("models/silero_vad.onnx.gz", base).href, wasm: options.wasmUrl ?? TINYASR_WASM_URL, lang };
  }
  const model = MODELS[options.model ?? "moonshine-base"] ?? options.model ?? MODELS["moonshine-base"]!;
  return { type: "load", lib: options.transformersUrl ?? TRANSFORMERS_URL, model, revision: options.revision, device: options.device ?? "auto" };
}

/** A speech model in a worker. One per page: the model loads once and every voice instance shares it. */
class LocalWorker implements Transcriber {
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
        worker = this.options.worker ? this.options.worker() : defaultWorker(isTinyasr(this.options.model));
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
      worker.postMessage(loadMessage(this.options));
    });
    return this.loading;
  }

  async transcribe(samples: Float32Array, hints?: string[]): Promise<string> {
    await this.ready();
    const id = ++this.next;
    return new Promise<string>((resolve, reject) => {
      this.waiting.set(id, { resolve, reject });
      this.worker!.postMessage({ type: "transcribe", id, audio: samples, ...(hints?.length ? { hints: hints.join(", ") } : {}) }, [samples.buffer]);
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

let shared: LocalWorker | undefined;
let sharedKey = "";
function sharedTranscriber(options: LocalSpeechOptions): LocalWorker {
  const key = JSON.stringify(loadMessage(options));
  if (!shared || (key !== sharedKey && !options.worker)) {
    shared?.shutdown();
    shared = new LocalWorker(options);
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
  /** Words to bias the model towards with each recording (TinyASR uses them). */
  keywords?: () => string[];

  constructor(
    private readonly handlers: EarHandlers,
    manual = false,
    private readonly options: LocalSpeechOptions = {},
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
      const hints = isTinyasr(this.options.model) ? this.keywords?.() : undefined; // Moonshine has no use for them
      const text = cleanTranscript(await this.engine.transcribe(samples, hints));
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
