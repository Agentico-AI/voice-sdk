/**
 * Runs Telegram's TinyASR speech-to-text in a worker (WebAssembly, one thread). The recogniser,
 * its features, tokeniser and decoding are all inside tinyasr.wasm; this file only moves bytes and
 * text. The language pack downloads once from Hugging Face and is kept in the Cache API.
 * Same messages as local-worker.ts: load, then transcribe; progress, ready, error and result back.
 */
export {}; // a module, so its names don't clash with local-worker.ts

interface Ctx {
  onmessage: ((e: MessageEvent) => void) | null;
  postMessage(m: unknown): void;
}
const ctx = self as unknown as Ctx;

interface Exports {
  memory: WebAssembly.Memory;
  tinyasr_alloc(n: number): number;
  tinyasr_dealloc(p: number, n: number): void;
  tinyasr_load(asr: number, asrLen: number, vad: number, vadLen: number, err: number, errLen: number): number;
  tinyasr_file_new(m: number, lang: number, beam: number, err: number, errLen: number): number;
  tinyasr_file_set_context(f: number, title: number, description: number, caption: number, score: number): void;
  tinyasr_file_push(f: number, pcm: number, n: number): void;
  tinyasr_file_finish(f: number): void;
  tinyasr_file_next(f: number): number;
  tinyasr_file_free(f: number): void;
}

let x: Exports | undefined;
let models = 0;
let lang = "en";

const bytes = () => new Uint8Array(x!.memory.buffer);
function str(p: number): string {
  if (!p) return "";
  const m = bytes();
  let e = p;
  while (m[e]) e++;
  return new TextDecoder().decode(m.slice(p, e));
}
function put(b: Uint8Array): [number, number] {
  const p = x!.tinyasr_alloc(b.length);
  bytes().set(b, p);
  return [p, b.length];
}
const cstr = (s: string) => put(new TextEncoder().encode(s + "\0"));
const free = ([p, n]: [number, number]) => x!.tinyasr_dealloc(p, n);

/** A file, from the cache if it's there, else downloaded (with progress) and cached. */
async function download(url: string, name: string): Promise<ArrayBuffer> {
  let cache: Cache | undefined;
  try {
    cache = await caches.open("voice-sdk-tinyasr");
    const hit = await cache.match(url);
    if (hit) {
      const b = await hit.arrayBuffer();
      ctx.postMessage({ type: "progress", file: name, loaded: b.byteLength, total: b.byteLength });
      return b;
    }
  } catch {
    cache = undefined; // no Cache API (private mode, file://): just download
  }
  const r = await fetch(url);
  if (!r.ok || !r.body) throw new Error(`${name}: ${r.status}`);
  const total = Number(r.headers.get("content-length")) || 0;
  const reader = r.body.getReader();
  const parts: Uint8Array[] = [];
  let loaded = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    parts.push(value);
    loaded += value.length;
    if (total) ctx.postMessage({ type: "progress", file: name, loaded, total });
  }
  const out = new Uint8Array(loaded);
  let o = 0;
  for (const p of parts) (out.set(p, o), (o += p.length));
  try {
    await cache?.put(url, new Response(out.slice()));
  } catch {
    /* full or blocked: it downloads again next time */
  }
  return out.buffer;
}

async function gunzip(buf: ArrayBuffer): Promise<Uint8Array> {
  const b = new Uint8Array(buf);
  if (b[0] !== 0x1f || b[1] !== 0x8b) return b; // already unpacked (a server sent it with Content-Encoding)
  return new Uint8Array(await new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer());
}

/** The relaxed-SIMD build where the browser has it (faster int8 dot products, the same results), else plain SIMD. */
async function wasm(base: string): Promise<WebAssembly.Module> {
  let last: unknown;
  for (const name of ["tinyasr-relaxed.wasm", "tinyasr.wasm"]) {
    try {
      const r = await fetch(new URL(name, base));
      if (!r.ok) throw new Error(`${name}: ${r.status}`);
      const b = await r.arrayBuffer();
      if (WebAssembly.validate(b)) return await WebAssembly.compile(b);
    } catch (e) {
      last = e;
    }
  }
  throw last ?? new Error("no TinyASR build runs here");
}

async function load(m: { wasm: string; model: string; vad: string; lang: string }): Promise<void> {
  const [mod, asr, vad] = await Promise.all([wasm(m.wasm),download(m.model, "model").then(gunzip), download(m.vad, "vad").then(gunzip)]);
  x = (await WebAssembly.instantiate(mod, { env: { now: () => performance.now() / 1000 } })).exports as unknown as Exports;
  const a = put(asr);
  const v = put(vad);
  const err = x.tinyasr_alloc(256);
  bytes()[err] = 0;
  models = x.tinyasr_load(a[0], a[1], v[0], v[1], err, 256);
  free(a);
  free(v);
  const why = str(err);
  x.tinyasr_dealloc(err, 256);
  if (!models) throw new Error(why || "TinyASR couldn't load the model");
  lang = m.lang;
}

/** Whole clip, full-context pass (beam 4). Hints bias it towards the app's own words. */
function transcribe(audio: Float32Array, hints?: string): string {
  const l = cstr(lang);
  const err = x!.tinyasr_alloc(512);
  bytes()[err] = 0;
  const f = x!.tinyasr_file_new(models, l[0], 0, err, 512);
  free(l);
  const why = str(err);
  x!.tinyasr_dealloc(err, 512);
  if (!f) throw new Error(why || "TinyASR couldn't start");
  try {
    if (hints) {
      const h = cstr(hints);
      x!.tinyasr_file_set_context(f, h[0], 0, 0, 0);
      free(h);
    }
    const p = x!.tinyasr_alloc(audio.length * 4);
    new Float32Array(x!.memory.buffer, p, audio.length).set(audio);
    x!.tinyasr_file_push(f, p, audio.length);
    x!.tinyasr_dealloc(p, audio.length * 4);
    x!.tinyasr_file_finish(f);
    const words: string[] = [];
    for (let r; (r = x!.tinyasr_file_next(f)); ) for (const w of JSON.parse(str(r)) as { text: string }[]) words.push(w.text);
    // A trailing "..." means the model thought the speaker might go on: a command is finished when the press ends.
    return words.join(" ").replace(/\s*(\.\.\.|…)$/, "");
  } finally {
    x!.tinyasr_file_free(f);
  }
}

ctx.onmessage = async (e: MessageEvent) => {
  const m = e.data as { type: string; id?: number; wasm?: string; model?: string; vad?: string; lang?: string; audio?: Float32Array; hints?: string };
  if (m.type === "load") {
    try {
      await load({ wasm: m.wasm!, model: m.model!, vad: m.vad!, lang: m.lang ?? "en" });
      transcribe(new Float32Array(16000)); // warm up, so the first real request isn't slow
      ctx.postMessage({ type: "ready", device: "wasm x1" });
    } catch (err) {
      ctx.postMessage({ type: "error", message: String((err as Error)?.message ?? err) });
    }
    return;
  }
  if (m.type === "transcribe") {
    try {
      ctx.postMessage({ type: "result", id: m.id, text: transcribe(m.audio!, m.hints).trim() });
    } catch (err) {
      ctx.postMessage({ type: "result", id: m.id, text: "", error: String((err as Error)?.message ?? err) });
    }
  }
};
