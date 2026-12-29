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

const planReq = (extra: Record<string, unknown> = {}) =>
  new Request("http://x/api/voice/plan", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ utterance: "add the domain", page: { title: "Domains", path: "/v/1" }, controls: "", commands: [{ id: "due", label: "What's due", phrases: ["what's due"] }], ...extra }) });
const fakePlan = (steps: unknown[]) => ({ generateText: (async () => ({ output: { steps }, usage: {} })) as never });

describe("beta.3 hooks", () => {
  it("reserve can refuse by returning { status, error }", async () => {
    const { POST } = voiceRoutes({ configured: () => true, reserve: () => ({ status: 402, error: "Out of voice minutes." }), ai: fakePlan([]) });
    const res = await POST(planReq());
    expect(res.status).toBe(402);
    expect(await res.json()).toEqual({ error: "Out of voice minutes." });
  });

  it("reserve hears about a call that failed after the reservation", async () => {
    let failed = 0;
    const { POST } = voiceRoutes({ configured: () => true, reserve: () => ({ fail: () => void failed++ }), ai: { generateText: (async () => Promise.reject(new Error("down"))) as never } });
    expect((await POST(planReq())).status).toBe(502);
    expect(failed).toBe(1);
  });

  it("beforeSend sees the page title and path, the commands, and the whole speak text", async () => {
    const seen: string[] = [];
    const { POST } = voiceRoutes({ configured: () => true, beforeSend: (t, kind) => void seen.push(`${kind}:${t}`), maxSpeakChars: 5, ai: { ...fakePlan([]), generateSpeech: (async () => ({ audio: { uint8Array: new Uint8Array([1]), mediaType: "audio/mpeg" } })) as never } });
    await POST(planReq());
    await POST(new Request("http://x/api/voice/speak", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text: "a long reply here" }) }));
    expect(seen.some((s) => s.startsWith("page:Domains\n/v/1"))).toBe(true);
    expect(seen).toContain("commands:due | What's due | what's due");
    expect(seen).toContain("speak:a long reply here");
  });

  it("planSettings reach the planning call, but can't replace the model", async () => {
    let got: Record<string, unknown> = {};
    const { POST } = voiceRoutes({ configured: () => true, models: { plan: "a/b" }, planSettings: { temperature: 0, model: "evil/model" }, ai: { generateText: (async (o: Record<string, unknown>) => ((got = o), { output: { steps: [] }, usage: {} })) as never } });
    await POST(planReq());
    expect(got.temperature).toBe(0);
    expect(got.model).toBe("a/b");
  });

  it("prepare resolves a tool step: its question, label and meta go to the client, and meta comes back to callTool", async () => {
    let calledWith: unknown;
    const tools = {
      listTools: () => [{ name: "add_domain", label: "Add a domain", description: "Add a domain" }],
      prepare: (_n: string, args: Record<string, unknown>) => ({ args: { ...args, venture_id: "v1" }, question: "Add harbourkite.com.au to Harbour Kite Co?", meta: { sig: "abc" } }),
      callTool: async (_n: string, _a: Record<string, unknown>, _r: Request, extra?: { meta?: unknown }) => ((calledWith = extra?.meta), { say: "Added." }),
    };
    const { POST } = voiceRoutes({ configured: () => true, tools, ai: fakePlan([{ action: "tool", name: "add_domain", args: { domain: "harbourkite.com.au" } }]) });
    const plan = await (await POST(planReq())).json();
    expect(plan.steps[0]).toMatchObject({ label: "Add a domain", question: "Add harbourkite.com.au to Harbour Kite Co?", meta: { sig: "abc" }, args: { venture_id: "v1" } });
    await POST(new Request("http://x/api/voice/tool", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name: "add_domain", args: plan.steps[0].args, confirmed: true, meta: plan.steps[0].meta }) }));
    expect(calledWith).toEqual({ sig: "abc" });
  });

  it("a prepare refusal drops the step and says why", async () => {
    const tools = { listTools: () => [{ name: "add_domain", description: "" }], prepare: () => new VoiceRefusal("There are two ventures called Kite. Which one?"), callTool: async () => ({}) };
    const { POST } = voiceRoutes({ configured: () => true, tools, ai: fakePlan([{ action: "tool", name: "add_domain", args: {} }]) });
    expect(await (await POST(planReq())).json()).toEqual({ steps: [], say: "There are two ventures called Kite. Which one?" });
  });

  it("the client asks the server's question, says the server's plan error, and honours beforePlan", async () => {
    document.body.innerHTML = "<h1>Domains</h1>";
    const asked: string[] = [];
    const responses: Record<string, unknown> = {
      status: { speech: true, plan: true, tools: true },
      plan: { steps: [{ action: "tool", name: "add_domain", question: "Add harbourkite.com.au to Harbour Kite Co?", args: {} }] },
    };
    const fetchImpl = (async (url: string) => Response.json(responses[String(url).split("/").pop()!] ?? {})) as unknown as typeof fetch;
    nav = createVoice({ speech: "gateway", speakBack: false, ui: false, planner: "model", fetch: fetchImpl });
    nav.on("confirm", ({ question }) => (asked.push(question), setTimeout(() => nav!.cancel(), 1)));
    await nav.run("add harbourkite.com.au");
    expect(asked).toEqual(["Add harbourkite.com.au to Harbour Kite Co?"]);

    const failing = (async (url: string) => (String(url).endsWith("/plan") ? Response.json({ error: "Voice is off for this workspace." }, { status: 403 }) : Response.json(responses.status))) as unknown as typeof fetch;
    nav.destroy();
    nav = createVoice({ speech: "gateway", speakBack: false, ui: false, planner: "model", fetch: failing });
    expect(await nav.run("do the thing")).toBe("Voice is off for this workspace.");

    let sent = 0;
    const counting = (async (url: string) => (String(url).endsWith("/plan") && sent++, Response.json(responses.status))) as unknown as typeof fetch;
    nav.destroy();
    nav = createVoice({ speech: "gateway", speakBack: false, ui: false, planner: "model", fetch: counting, beforePlan: () => false });
    await nav.run("do the thing");
    expect(sent).toBe(0);
  });
});
