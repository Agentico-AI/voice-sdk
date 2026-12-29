// @vitest-environment jsdom
// Fixes from the Launcha trial (29 Dec 2026).
import { afterEach, describe, expect, it } from "vitest";
import { encodeWav, toMono } from "../src/audio";
import { createVoice, type VoiceController } from "../src";
import { VoiceRefusal, voiceRoutes } from "../src/next";

let nav: VoiceController | undefined;
afterEach(() => {
  nav?.destroy();
  nav = undefined;
  document.body.innerHTML = "";
});

describe("WAV upload", () => {
  it("writes a 16 kHz mono 16-bit WAV header and samples", async () => {
    const wav = encodeWav(new Float32Array([0, 1, -1, 0.5]), 16000);
    const v = new DataView(await wav.arrayBuffer());
    const tag = (at: number) => String.fromCharCode(...[0, 1, 2, 3].map((i) => v.getUint8(at + i)));
    expect(wav.type).toBe("audio/wav");
    expect([tag(0), tag(8), tag(12), tag(36)]).toEqual(["RIFF", "WAVE", "fmt ", "data"]);
    expect(v.getUint16(22, true)).toBe(1);
    expect(v.getUint32(24, true)).toBe(16000);
    expect(v.getUint16(34, true)).toBe(16);
    expect(v.getUint32(40, true)).toBe(8);
    expect([v.getInt16(46, true), v.getInt16(48, true)]).toEqual([0x7fff, -0x8000]);
  });

  it("mixes stereo down to mono", () => {
    expect(Array.from(toMono([new Float32Array([1, 0]), new Float32Array([0, 1])]))).toEqual([0.5, 0.5]);
  });
});

describe("overlay and host dialogs", () => {
  it("a click in the voice panel doesn't reach the page, so an open dialog stays open", async () => {
    nav = createVoice({ speech: "none", speakBack: false });
    await nav.start();
    let outside = 0;
    document.addEventListener("pointerdown", () => outside++);
    document.addEventListener("focusin", () => outside++);
    const host = document.querySelector("voice-overlay")!;
    const input = host.shadowRoot!.querySelector("input")!;
    input.dispatchEvent(new Event("pointerdown", { bubbles: true, composed: true }));
    input.dispatchEvent(new FocusEvent("focusin", { bubbles: true, composed: true }));
    expect(outside).toBe(0);
  });

  it("can sit bottom-left", async () => {
    nav = createVoice({ speech: "none", speakBack: false, uiPosition: "bottom-left" });
    await nav.start();
    expect(document.querySelector("voice-overlay")!.shadowRoot!.querySelector(".panel")!.getAttribute("data-pos")).toBe("bottom-left");
  });
});

describe("server hooks", () => {
  it("a VoiceRefusal from reserve goes back with its own message and status", async () => {
    const { POST } = voiceRoutes({
      configured: () => true,
      reserve: () => {
        throw new VoiceRefusal("You've used today's voice allowance.", 429);
      },
      ai: { generateText: (async () => ({})) as never },
    });
    const res = await POST(new Request("http://x/api/voice/plan", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ utterance: "hi", page: { title: "t", path: "/" }, controls: "", commands: [] }) }));
    expect(res.status).toBe(429);
    expect(await res.json()).toEqual({ error: "You've used today's voice allowance." });
  });

  it("env vars don't override models the app set", async () => {
    process.env.VOICE_PLAN_MODEL = "someone/else";
    try {
      let used: unknown;
      const { POST } = voiceRoutes({
        configured: () => true,
        models: { plan: "anthropic/claude-haiku-5.5" },
        ai: { generateText: (async (o: { model: unknown }) => ((used = o.model), { output: { steps: [] } })) as never },
      });
      await POST(new Request("http://x/api/voice/plan", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ utterance: "hi", page: { title: "t", path: "/" }, controls: "", commands: [] }) }));
      expect(used).toBe("anthropic/claude-haiku-5.5");
    } finally {
      delete process.env.VOICE_PLAN_MODEL;
    }
  });
});
