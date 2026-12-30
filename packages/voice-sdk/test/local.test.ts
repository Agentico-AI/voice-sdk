// @vitest-environment jsdom
// Local speech: Moonshine in the browser. The real model is checked by hand in Chrome; these test the plumbing.
import { describe, expect, it, vi } from "vitest";
import { LocalEar, preloadLocalSpeech, closeLocalSpeech, trimSilence, type Transcriber } from "../src/local";

const tone = (secs: number, amp: number) => Float32Array.from({ length: Math.round(secs * 16000) }, (_, i) => amp * Math.sin(i / 5));
const join = (...parts: Float32Array[]) => {
  const out = new Float32Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) (out.set(p, o), (o += p.length));
  return out;
};

describe("trimSilence", () => {
  it("cuts long silence to a short pad and lifts a quiet clip", () => {
    const clip = join(new Float32Array(16000 * 3), tone(1, 0.1), new Float32Array(16000 * 3));
    const out = trimSilence(clip);
    expect(out.length / 16000).toBeGreaterThan(1.4);
    expect(out.length / 16000).toBeLessThan(1.8);
    expect(Math.max(...out.map(Math.abs))).toBeCloseTo(0.4, 2); // lifted 4x, the most it lifts
  });

  it("returns nothing for pure silence", () => {
    expect(trimSilence(new Float32Array(16000)).length).toBe(0);
  });
});

describe("LocalEar", () => {
  const handlers = () => ({ onText: vi.fn(), onError: vi.fn(), onTranscribing: vi.fn() });

  it("decodes, trims and transcribes, then hands over clean text", async () => {
    const h = handlers();
    const engine: Transcriber = { ready: async () => undefined, transcribe: vi.fn(async () => "  open the brand  "), close() {} };
    const ear = new LocalEar(h, true, {}, { engine, decode: async () => join(new Float32Array(16000), tone(1, 0.3), new Float32Array(16000)) });
    await ear.transcribe(new Blob(["x"]));
    expect(h.onText).toHaveBeenCalledWith("open the brand");
    expect((engine.transcribe as unknown as { mock: { calls: Float32Array[][] } }).mock.calls[0]![0]!.length).toBeLessThan(16000 * 2);
  });

  it("says it didn't catch that for silence or an empty result, without calling the model for silence", async () => {
    const h = handlers();
    const engine: Transcriber = { ready: async () => undefined, transcribe: vi.fn(async () => ""), close() {} };
    const silent = new LocalEar(h, true, {}, { engine, decode: async () => new Float32Array(32000) });
    await silent.transcribe(new Blob(["x"]));
    expect(engine.transcribe).not.toHaveBeenCalled();
    const empty = new LocalEar(h, true, {}, { engine, decode: async () => tone(1, 0.3) });
    await empty.transcribe(new Blob(["x"]));
    expect(h.onError.mock.calls.map((c) => c[0].code)).toEqual(["no_speech", "no_speech"]);
    expect(h.onText).not.toHaveBeenCalled();
  });
});

describe("the Moonshine worker protocol", () => {
  it("loads once, reports progress, and matches results to requests", async () => {
    const posted: { type: string; id?: number; lib?: string; model?: string }[] = [];
    class FakeWorker {
      onmessage: ((e: MessageEvent) => void) | null = null;
      onerror: (() => void) | null = null;
      postMessage(m: { type: string; id?: number; lib?: string; model?: string }) {
        posted.push(m);
        const reply = (d: unknown) => setTimeout(() => this.onmessage?.({ data: d } as MessageEvent), 1);
        if (m.type === "load") {
          reply({ type: "progress", file: "a.onnx", loaded: 50, total: 100 });
          reply({ type: "ready", device: "wasm x1" });
        } else reply({ type: "result", id: m.id, text: "go to domains" });
      }
      terminate() {}
    }
    closeLocalSpeech();
    const progress: (number | undefined)[] = [];
    const opts = { model: "moonshine-tiny", worker: () => new FakeWorker() as unknown as Worker };
    await preloadLocalSpeech(opts, (p) => progress.push(p));
    await preloadLocalSpeech(opts);
    expect(posted.filter((m) => m.type === "load")).toHaveLength(1);
    expect(posted[0]!.model).toBe("onnx-community/moonshine-tiny-ONNX");
    expect(posted[0]!.lib).toMatch(/^https:\/\/cdn\.jsdelivr\.net\/npm\/@huggingface\/transformers@/);
    expect(progress).toEqual([0.5]);
    const h = { onText: vi.fn(), onError: vi.fn() };
    const ear = new LocalEar(h, true, opts, { decode: async () => tone(1, 0.3) });
    await ear.transcribe(new Blob(["x"]));
    expect(h.onText).toHaveBeenCalledWith("go to domains");
    closeLocalSpeech();
  });
});
