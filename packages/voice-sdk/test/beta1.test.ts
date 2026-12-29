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
  new Request("http://x/api/voice/plan", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ utterance: "add the domain", page: { title: "Domains", path: "/v/1" }, controls: "", commands: [{ id: "due", label: "What's due", phrases: ["what's due"] }], tools: "all", ...extra }) });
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

describe("beta.4", () => {
  it("the snapshot keeps whole values and labelledby names; only the sent text is clipped", async () => {
    const { snapshot } = await import("../src");
    const long = "x".repeat(120);
    document.body.innerHTML = `<span id="lbl">Notes for the accountant ${"y".repeat(100)}</span><input aria-labelledby="lbl" value="${long}">`;
    const snap = snapshot();
    const c = snap.controls.find((k) => k.role === "textbox")!;
    expect(c.value).toBe(long);
    expect(c.name.length).toBeGreaterThan(100);
    expect(snap.text).toContain(`value="${"x".repeat(80)}"`);
    expect(snap.text).not.toContain("x".repeat(81));
  });

  it("beforePlan gets the full snapshot and can refuse with its own message", async () => {
    document.body.innerHTML = `<h1>Domains</h1><input aria-label="Note" value="${"z".repeat(100)}">`;
    let sent = 0;
    const fetchImpl = (async (url: string) => (String(url).endsWith("/plan") && sent++, Response.json({ speech: true, plan: true, tools: false }))) as unknown as typeof fetch;
    let seenValue = "";
    nav = createVoice({ speech: "gateway", speakBack: false, ui: false, planner: "model", fetch: fetchImpl, beforePlan: (_req, page) => ((seenValue = page.controls.find((c) => c.role === "textbox")?.value ?? ""), "That page has something I won't send.") });
    expect(await nav.run("do the thing")).toBe("That page has something I won't send.");
    expect(seenValue.length).toBe(100);
    expect(sent).toBe(0);
  });

  it("every chunk of one spoken reply carries the same reply id", async () => {
    const { GatewayVoice } = await import("../src");
    const headers: Headers[] = [];
    const fetchImpl = (async (_u: string, init: RequestInit) => (headers.push(new Headers(init.headers)), new Response(new Blob([new Uint8Array([1])], { type: "audio/mpeg" })))) as unknown as typeof fetch;
    const voice = new GatewayVoice("/api/voice", fetchImpl);
    (globalThis as { Audio?: unknown }).Audio = class {
      onended?: () => void;
      play() {
        setTimeout(() => this.onended?.(), 1);
        return Promise.resolve();
      }
      pause() {}
      addEventListener(t: string, f: () => void) {
        if (t === "ended") this.onended = f;
      }
      removeEventListener() {}
    };
    URL.createObjectURL ??= () => "blob:x";
    URL.revokeObjectURL ??= () => undefined;
    await voice.speak("First sentence here. Second sentence here. Third one to finish it off nicely.").catch(() => undefined);
    const ids = new Set(headers.map((h) => h.get("x-voice-reply")));
    expect(headers.length).toBeGreaterThan(0);
    expect(ids.size).toBe(1);
  });

  it("an app that names a speech model, or no voice, beats VOICE_TTS_VOICE", async () => {
    process.env.VOICE_TTS_VOICE = "env-voice";
    try {
      const voices: unknown[] = [];
      const ai = { generateSpeech: (async (o: { voice?: string }) => (voices.push(o.voice), { audio: { uint8Array: new Uint8Array([1]), mediaType: "audio/mpeg" } })) as never };
      const speak = () => new Request("http://x/api/voice/speak", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text: "hi" }) });
      await voiceRoutes({ configured: () => true, ai, models: { voice: undefined } }).POST(speak());
      await voiceRoutes({ configured: () => true, ai, models: { tts: "microsoft/mai-voice-2.1-flash" } }).POST(speak());
      await voiceRoutes({ configured: () => true, ai }).POST(speak());
      expect(voices).toEqual([undefined, undefined, "env-voice"]);
    } finally {
      delete process.env.VOICE_TTS_VOICE;
    }
  });

  it("counts as set up on Vercel, where the OIDC token comes with each request", async () => {
    const prev = { key: process.env.AI_GATEWAY_API_KEY, vercel: process.env.VERCEL };
    delete process.env.AI_GATEWAY_API_KEY;
    delete process.env.VERCEL;
    try {
      const { GET } = voiceRoutes();
      const status = (h: Record<string, string> = {}) => GET(new Request("http://x/api/voice/status", { headers: h })).then((r) => r.json());
      expect(await status()).toMatchObject({ speech: false });
      expect(await status({ "x-vercel-oidc-token": "t" })).toMatchObject({ speech: true });
    } finally {
      if (prev.key !== undefined) process.env.AI_GATEWAY_API_KEY = prev.key;
      if (prev.vercel !== undefined) process.env.VERCEL = prev.vercel;
    }
  });
});

describe("hearing the app's own words", () => {
  it("fixes a merged word that sounds like an app phrase", async () => {
    const { fixMishears } = await import("../src");
    expect(fixMishears("Adventure called Harbour Kite", ["Add venture", "Brand", "Domains"])).toBe("add venture called Harbour Kite");
    expect(fixMishears("adventure.", ["Add venture"])).toBe("add venture.");
  });

  it("leaves words the app really uses alone", async () => {
    const { fixMishears } = await import("../src");
    expect(fixMishears("open adventure co", ["Add venture", "Adventure Co"])).toBe("open adventure co");
    expect(fixMishears("add venture", ["Add venture"])).toBe("add venture");
    expect(fixMishears("open brand", ["Add venture", "Brand"])).toBe("open brand");
  });

  it("works out of the box from what's on screen", async () => {
    document.body.innerHTML = `<button type="button" id="b">Add venture</button>`;
    let clicked = 0;
    document.getElementById("b")!.addEventListener("click", () => clicked++);
    nav = createVoice({ speech: "none", speakBack: false, planner: "local", agent: { settleMs: 5 } });
    const heard: string[] = [];
    nav.on("heard", (t) => heard.push(t));
    await nav.handleText("Adventure");
    expect(heard).toEqual(["add venture"]);
    expect(clicked).toBe(1);
  });

  it("app corrections run first, for anything the page doesn't show", async () => {
    nav = createVoice({ speech: "none", speakBack: false, corrections: { "lunch a": "Launcha" }, agent: false });
    const heard: string[] = [];
    nav.on("heard", (t) => heard.push(t));
    await nav.handleText("open lunch a settings");
    expect(heard).toEqual(["open Launcha settings"]);
  });
});

describe("sounds instead of read-backs", () => {
  it("plays a ding and stays quiet on success, and a dull tone on failure", async () => {
    document.body.innerHTML = `<h1>Brand</h1><button type="button">Generate concepts</button>`;
    const played: string[] = [];
    nav = createVoice({ speech: "none", planner: "local", feedback: "sounds", agent: { settleMs: 5 } });
    const chimes = (nav as unknown as { chimes: { play(k: string): void } }).chimes;
    chimes.play = (k: string) => void played.push(k);
    const spoken: string[] = [];
    (nav as unknown as { voice: unknown }).voice = { kind: "browser", unlock() {}, cancel() {}, speak: async (t: string) => (spoken.push(t), true) };
    await nav.run("click generate concepts");
    await nav.run("click the purple elephant");
    expect(played).toEqual(["ok", "fail"]);
    expect(spoken).toEqual([]);
  });
});
