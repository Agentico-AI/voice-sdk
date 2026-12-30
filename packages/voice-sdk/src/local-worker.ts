/**
 * Runs Moonshine speech-to-text in a worker, so the page never stalls. Everything happens on this
 * machine: the model downloads once (from Hugging Face) and the browser caches it. The library is
 * loaded from a URL the page sends, so bundlers leave it alone and apps can self-host it.
 */
interface Ctx {
  onmessage: ((e: MessageEvent) => void) | null;
  postMessage(m: unknown): void;
  crossOriginIsolated?: boolean;
  navigator: Navigator & { gpu?: { requestAdapter(): Promise<unknown> }; hardwareConcurrency?: number };
}
const ctx = self as unknown as Ctx;

type Asr = (audio: Float32Array) => Promise<{ text?: string } | { text?: string }[]>;
let asr: Asr | undefined;

async function hasWebGPU(): Promise<boolean> {
  try {
    return !!(ctx.navigator.gpu && (await ctx.navigator.gpu.requestAdapter()));
  } catch {
    return false;
  }
}

async function load(lib: string, model: string, device: string, revision?: string): Promise<string> {
  const mod = (await import(/* webpackIgnore: true */ /* @vite-ignore */ lib)) as {
    pipeline: (task: string, model: string, opts: Record<string, unknown>) => Promise<Asr>;
    env: { allowLocalModels?: boolean; backends?: { onnx?: { wasm?: { numThreads?: number } } } };
  };
  mod.env.allowLocalModels = false;
  const progress_callback = (p: unknown) => ctx.postMessage({ type: "progress", ...(p as object) });
  if (device !== "wasm" && (await hasWebGPU())) {
    try {
      asr = await mod.pipeline("automatic-speech-recognition", model, { device: "webgpu", dtype: { encoder_model: "fp32", decoder_model_merged: "q4" }, progress_callback, ...(revision ? { revision } : {}) });
      return "webgpu";
    } catch {
      asr = undefined; // fall back to the CPU
    }
  }
  const threads = ctx.crossOriginIsolated ? Math.max(1, Math.min(8, (ctx.navigator.hardwareConcurrency || 4) - 2)) : 1;
  if (mod.env.backends?.onnx?.wasm) mod.env.backends.onnx.wasm.numThreads = threads;
  asr = await mod.pipeline("automatic-speech-recognition", model, { device: "wasm", dtype: "q8", progress_callback, ...(revision ? { revision } : {}) });
  return `wasm x${threads}`;
}

ctx.onmessage = async (e: MessageEvent) => {
  const m = e.data as { type: string; id?: number; lib?: string; model?: string; revision?: string; device?: string; audio?: Float32Array };
  if (m.type === "load") {
    try {
      const used = await load(m.lib!, m.model!, m.device ?? "auto", m.revision);
      await asr!(new Float32Array(16000)); // warm up, so the first real request isn't slow
      ctx.postMessage({ type: "ready", device: used });
    } catch (err) {
      ctx.postMessage({ type: "error", message: String((err as Error)?.message ?? err) });
    }
    return;
  }
  if (m.type === "transcribe") {
    try {
      const out = await asr!(m.audio!);
      const text = Array.isArray(out) ? out.map((o) => o.text ?? "").join(" ") : (out.text ?? "");
      ctx.postMessage({ type: "result", id: m.id, text: text.trim() });
    } catch (err) {
      ctx.postMessage({ type: "result", id: m.id, text: "", error: String((err as Error)?.message ?? err) });
    }
  }
};
