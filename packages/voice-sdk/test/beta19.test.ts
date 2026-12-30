// @vitest-environment jsdom
// Presets and speech hints (30 Dec 2026).
import { describe, expect, it } from "vitest";
import { readKeywords, voiceRoutes } from "../src/next";
import { createVoice } from "../src";
import { GatewayEar } from "../src/speech";

const wav = () => new Request("http://x/api/voice/transcribe", { method: "POST", headers: { "content-type": "audio/wav", "x-voice-keywords": encodeURIComponent(JSON.stringify(["venture", "ABN", "me@x.com", "12345678"])) }, body: new Uint8Array([1, 2, 3]) });

function capture() {
  const calls: Record<string, unknown>[] = [];
  const ai = {
    transcribe: (async (o: Record<string, unknown>) => { calls.push(o); return { text: "add venture", durationInSeconds: 1 }; }) as never,
    generateText: (async (o: Record<string, unknown>) => { calls.push(o); return { output: { steps: [] }, usage: {} }; }) as never,
  };
  return { calls, ai };
}

describe("server presets", () => {
  it("private (default) requires ZDR and no training, and hints MAI with the page's words", async () => {
    const { calls, ai } = capture();
    const { POST } = voiceRoutes({ configured: () => true, allowAnonymous: true, ai, keywords: ["Saltbush"] });
    expect((await POST(wav())).status).toBe(200);
    const po = calls[0]!.providerOptions as Record<string, Record<string, unknown>>;
    expect(calls[0]!.model).toBe("microsoft/mai-transcribe-2.5");
    expect(po.gateway).toEqual({ zeroDataRetention: true, disallowPromptTraining: true });
    expect((po.azure!.phraseList as { phrases: string[] }).phrases).toEqual(["Saltbush", "venture", "ABN"]);
  });

  it("region pins planning, accuracy switches to Scribe without ZDR", async () => {
    const a = capture();
    const plan = voiceRoutes({ configured: () => true, allowAnonymous: true, ai: a.ai, region: "au" });
    await plan.POST(new Request("http://x/api/voice/plan", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ utterance: "open brand", page: { title: "x", path: "/" }, controls: "", commands: [] }) }));
    expect((a.calls[0]!.providerOptions as Record<string, Record<string, unknown>>).gateway).toMatchObject({ zeroDataRetention: true, inferenceRegion: { scope: "zone", geoRegion: "au" } });
    const b = capture();
    await voiceRoutes({ configured: () => true, allowAnonymous: true, ai: b.ai, preset: "accuracy" }).POST(wav());
    expect(b.calls[0]!.model).toBe("elevenlabs/scribe-v3");
    expect(b.calls[0]!.providerOptions).toBeUndefined();
  });

  it("readKeywords drops emails and long numbers", () => {
    expect(readKeywords(wav())).toEqual(["venture", "ABN"]);
  });
});

describe("client", () => {
  it("presets set speech and planner defaults, explicit options still win", () => {
    const v = createVoice({ preset: "hybrid", ui: false });
    expect((v as unknown as { options: { speech: string; planner: string } }).options).toMatchObject({ speech: "local", planner: "model" });
    v.destroy();
    const w = createVoice({ preset: "private", speech: "browser", ui: false });
    expect((w as unknown as { options: { speech: string } }).options.speech).toBe("browser");
    w.destroy();
  });

  it("GatewayEar sends hint words in x-voice-keywords", async () => {
    let sent: Headers | undefined;
    const fetchImpl = (async (_u: string, init: RequestInit) => { sent = new Headers(init.headers); return new Response(JSON.stringify({ text: "hi" })); }) as unknown as typeof fetch;
    const ear = new GatewayEar("/api/voice", { onText: () => {}, onError: () => {} }, fetchImpl, false, "original");
    ear.keywords = () => ["venture"];
    await (ear as unknown as { transcribe(b: Blob): Promise<void> }).transcribe(new Blob(["x"], { type: "audio/wav" }));
    expect(JSON.parse(decodeURIComponent(sent!.get("x-voice-keywords")!))).toEqual(["venture"]);
  });
});
