// @vitest-environment jsdom
// Gaps from wiring beta.5 into Launcha (29 Dec 2026).
import { afterEach, describe, expect, it, vi } from "vitest";
import { createVoice, snapshot, type VoiceController } from "../src";
import { perform } from "../src/executor";
import { mentioned } from "../src/safety";
import { voiceRoutes } from "../src/next";

let nav: VoiceController | undefined;
afterEach(() => {
  nav?.destroy();
  nav = undefined;
  document.body.innerHTML = "";
});

const fakeVoice = (spoken: string[]) => ({ kind: "browser", unlock() {}, cancel() {}, speak: async (t: string) => (spoken.push(t), true) });

/** A Radix Select lookalike: a trigger button, a hidden native select, and a listbox portal on click. */
function radixSelect(label: string, choices: string[], value = choices[0]!) {
  document.body.insertAdjacentHTML(
    "beforeend",
    `<div><span id="lbl-${label}">${label}</span><button type="button" role="combobox" aria-labelledby="lbl-${label}" aria-controls="list-${label}" aria-expanded="false"><span>${value}</span></button>
    <div aria-hidden="true" style="position:absolute"><select tabindex="-1">${choices.map((c) => `<option value="${c.toLowerCase()}">${c}</option>`).join("")}</select></div></div>`,
  );
  const trigger = document.querySelector<HTMLButtonElement>(`[aria-controls="list-${label}"]`)!;
  trigger.addEventListener("click", () => {
    trigger.setAttribute("aria-expanded", "true");
    document.body.insertAdjacentHTML("beforeend", `<div role="listbox" id="list-${label}">${choices.map((c) => `<div role="option">${c}</div>`).join("")}</div>`);
    document.querySelectorAll(`#list-${label} [role=option]`).forEach((o) =>
      o.addEventListener("click", () => {
        trigger.querySelector("span")!.textContent = o.textContent;
        trigger.setAttribute("aria-expanded", "false");
        document.getElementById(`list-${label}`)!.remove();
      }),
    );
  });
  return trigger;
}

describe("custom dropdowns", () => {
  it("lists the choices from the hidden select, and sets one by opening it and clicking the option", async () => {
    const trigger = radixSelect("Type", ["Sole trader", "Company", "Trust"]);
    const c = snapshot().controls.find((x) => x.name === "Type")!;
    expect(c.role).toBe("combobox");
    expect(c.options).toEqual(["Sole trader", "Company", "Trust"]);
    expect(c.value).toBe("Sole trader");
    expect(snapshot().text).toContain("options Sole trader|Company|Trust");
    expect(await perform({ action: "set", id: c.id, value: "trust" }, c)).toBe("chose Trust in Type");
    expect(trigger.textContent).toBe("Trust");
  });

  it("says which choices there are when the one asked for isn't there", async () => {
    radixSelect("Type", ["Sole trader", "Company"]);
    const c = snapshot().controls.find((x) => x.name === "Type")!;
    await expect(perform({ action: "set", id: c.id, value: "partnership" }, c)).rejects.toThrow(/no "partnership" option. It has Sole trader, Company/);
  });

  it("won't tick a dropdown", async () => {
    radixSelect("Type", ["Sole trader", "Company"]);
    const c = snapshot().controls.find((x) => x.name === "Type")!;
    await expect(perform({ action: "check", id: c.id }, c)).rejects.toThrow("isn't a tick box");
  });
});

describe("only change what was mentioned", () => {
  it("matches the control's name or the value, with word endings and sound-alikes", () => {
    radixSelect("Type", ["Sole trader", "Company"]);
    document.body.insertAdjacentHTML("beforeend", `<label><input type="checkbox"> Registered for GST</label>`);
    const snap = snapshot();
    const type = snap.controls.find((c) => c.name === "Type")!;
    const gst = snap.controls.find((c) => c.name === "Registered for GST")!;
    expect(mentioned("It is registered for GST", gst)).toBe(true);
    expect(mentioned("It is registered for GST", type, "Company")).toBe(false);
    expect(mentioned("make it a company", type, "Company")).toBe(true);
    expect(mentioned("change the type", type, "Trust")).toBe(true);
  });

  it("refuses a model step that changes a field nobody asked about, and says so", async () => {
    radixSelect("Type", ["Sole trader", "Company"]);
    document.body.insertAdjacentHTML("beforeend", `<label><input type="checkbox"> Registered for GST</label>`);
    const snap = snapshot();
    const typeId = snap.controls.find((c) => c.name === "Type")!.id;
    const gstId = snap.controls.find((c) => c.name === "Registered for GST")!.id;
    const fetchImpl = (async (url: string) =>
      String(url).endsWith("/plan") ? Response.json({ steps: [{ action: "check", id: gstId }, { action: "set", id: typeId, value: "Company" }] }) : Response.json({ speech: true, plan: true })) as unknown as typeof fetch;
    nav = createVoice({ speech: "gateway", speakBack: false, ui: false, planner: "model", fetch: fetchImpl, agent: { settleMs: 1 } });
    const said = await nav.run("It is registered for GST");
    expect((document.querySelector("input[type=checkbox]") as HTMLInputElement).checked).toBe(true);
    expect(document.querySelector("[role=combobox]")!.textContent).toBe("Sole trader");
    expect(said).toContain("You didn't mention Type, so I left it alone.");
  });
});

describe("a dialog submit reads back what it will send", () => {
  it("asks 'Add domain with Domain coffeeshop.com.au?' and leaves sensitive fields out", async () => {
    document.body.innerHTML = `<div role="dialog" aria-modal="true" aria-label="Add a domain"><label>Domain <input name="domain" value="coffeeshop.com.au"></label><label>Password <input type="password" value="hunter2"></label><button type="submit">Add domain</button></div>`;
    nav = createVoice({ speech: "none", planner: "local", agent: { settleMs: 1 } });
    const asked: string[] = [];
    nav.on("confirm", ({ question }) => (asked.push(question), setTimeout(() => nav!.cancel(), 1)));
    await nav.run("click add domain");
    expect(asked).toEqual(["Add domain with Domain coffeeshop.com.au?"]);
  });
});

describe("beforeSpeak covers questions too", () => {
  it("checks confirm questions, and can show its own message", async () => {
    document.body.innerHTML = `<button type="button">Publish post</button>`;
    const seen: string[] = [];
    const spoken: string[] = [];
    nav = createVoice({ speech: "none", planner: "local", agent: { settleMs: 1 }, beforeSpeak: (t) => (seen.push(t), { say: false, show: "Hidden." }) });
    (nav as unknown as { voice: unknown }).voice = fakeVoice(spoken);
    nav.on("confirm", () => setTimeout(() => nav!.cancel(), 1));
    await nav.run("click publish post");
    expect(seen[0]).toBe('Click "Publish post"?');
    expect(spoken).toEqual([]);
  });

  it("false keeps the reply quiet and shows a short note instead", async () => {
    document.body.innerHTML = `<button type="button">Generate concepts</button>`;
    const spoken: string[] = [];
    nav = createVoice({ speech: "none", planner: "local", agent: { settleMs: 1 }, beforeSpeak: () => false });
    (nav as unknown as { voice: unknown }).voice = fakeVoice(spoken);
    const shown: string[] = [];
    const overlay = (nav as unknown as { overlay?: { setMessage(t: string): void } }).overlay;
    if (overlay) overlay.setMessage = (t: string) => void shown.push(t);
    await nav.run("click generate concepts");
    expect(spoken).toEqual([]);
    if (overlay) expect(shown.at(-1)).toBe("That wasn't read out.");
  });
});

describe("reserve once per reply", () => {
  it("passes the reply id, chunk and size to reserve, and drops malformed headers", async () => {
    const reserve = vi.fn(() => undefined);
    const ai = { transcribe: vi.fn() as never, generateText: vi.fn() as never, generateSpeech: vi.fn(async () => ({ audio: { uint8Array: new Uint8Array([1]), mediaType: "audio/mpeg" } })) as never };
    const { POST } = voiceRoutes({ configured: () => true, ai, reserve });
    const speak = (headers: Record<string, string>) => POST(new Request("http://x/api/voice/speak", { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify({ text: "Hello there" }) }));
    await speak({ "x-voice-reply": "3f2b9c1e-1111-4222-8333-944455556666", "x-voice-chunk": "1/3" });
    await speak({ "x-voice-reply": "<script>", "x-voice-chunk": "9/3" });
    expect(reserve.mock.calls[0]).toEqual(["speak", expect.any(Request), { size: 11, reply: "3f2b9c1e-1111-4222-8333-944455556666", chunk: 1, chunks: 3 }]);
    expect(reserve.mock.calls[1]![2]).toEqual({ size: 11 });
  });
});

describe("from the Dispatch Eve trial", () => {
  it("app risk words ask first", async () => {
    const { assess } = await import("../src/safety");
    document.body.innerHTML = `<button type="button">Pause all agents</button><button type="button">Open audit log</button>`;
    const [pause, open] = snapshot().controls;
    expect(assess({ action: "click", id: pause!.id }, pause!)).toBe("safe");
    expect(assess({ action: "click", id: pause!.id }, pause!, { riskWords: ["pause all"] })).toBe("confirm");
    expect(assess({ action: "click", id: open!.id }, open!, { riskWords: ["pause all"] })).toBe("safe");
  });

  it("an auth hook that throws refuses with 401 instead of a raw 500", async () => {
    const onError = vi.fn();
    const { GET } = voiceRoutes({ configured: () => true, onError, auth: () => { throw new Error("db down"); } });
    const res = await GET(new Request("http://x/api/voice/status"));
    expect(res.status).toBe(401);
    expect(onError).toHaveBeenCalledWith("voice.auth", { name: "Error" });
  });

  it("the panel's typing hint can be changed", () => {
    nav = createVoice({ speech: "none", placeholder: "Or type: go to approvals" });
    nav.openPanel();
    expect(document.querySelector("voice-overlay")!.shadowRoot!.querySelector("input")!.placeholder).toBe("Or type: go to approvals");
  });
});

describe("a dropdown that swaps its trigger on first open", () => {
  it("follows the new trigger and picks the option", async () => {
    document.body.innerHTML = `<div id="wrap"><span id="lbl">Type</span><button type="button" role="combobox" aria-labelledby="lbl" aria-expanded="false" data-testid="entity-type">Sole trader</button></div>`;
    const stand = document.querySelector<HTMLButtonElement>("[role=combobox]")!;
    stand.addEventListener("click", () => {
      // The stand-in is replaced by the real trigger, which opens straight away.
      const wrap = document.getElementById("wrap")!;
      wrap.innerHTML = `<span id="lbl">Type</span><button type="button" role="combobox" aria-labelledby="lbl" aria-controls="lst" aria-expanded="true" data-testid="entity-type">Sole trader</button>`;
      document.body.insertAdjacentHTML("beforeend", `<div role="listbox" id="lst"><div role="option">Sole trader</div><div role="option">Company</div></div>`);
      const real = wrap.querySelector<HTMLButtonElement>("[role=combobox]")!;
      real.focus();
      document.querySelectorAll("#lst [role=option]").forEach((o) => o.addEventListener("click", () => ((real.textContent = o.textContent), document.getElementById("lst")!.remove())));
    });
    const c = snapshot().controls.find((x) => x.name === "Type")!;
    expect(await perform({ action: "set", id: c.id, value: "company" }, c)).toBe("chose Company in Type");
    expect(document.querySelector("[role=combobox]")!.textContent).toBe("Company");
  });
});

describe("from the Agentico admin trial", () => {
  it("beforeStep can skip a step or stop with the app's own message", async () => {
    document.body.innerHTML = `<button type="button">Generate concepts</button>`;
    let clicks = 0;
    document.querySelector("button")!.addEventListener("click", () => clicks++);
    nav = createVoice({ speech: "none", planner: "local", agent: { settleMs: 1 }, beforeStep: () => "Voice can't do that here." });
    expect(await nav.run("click generate concepts")).toContain("Voice can't do that here.");
    nav.destroy();
    nav = createVoice({ speech: "none", planner: "local", agent: { settleMs: 1 }, beforeStep: () => false });
    expect(await nav.run("click generate concepts")).toBe("OK, I didn't do that.");
    expect(clicks).toBe(0);
  });

  it("asks before an Email button", async () => {
    const { riskOfText } = await import("../src/safety");
    expect(riskOfText("Email client")).toBe("confirm");
  });

  it("a tool can open a same-site page, never another site", async () => {
    const opened: string[] = [];
    const tool = (open: string) => (async (url: string) => (String(url).endsWith("/plan") ? Response.json({ steps: [{ action: "tool", name: "find", readOnly: true }] }) : String(url).endsWith("/tool") ? Response.json({ open }) : Response.json({ speech: true, plan: true, tools: true }))) as unknown as typeof fetch;
    document.body.innerHTML = "<h1>Admin</h1>";
    nav = createVoice({ speech: "gateway", speakBack: false, ui: false, planner: "model", tools: "read", navigate: (p) => opened.push(p), fetch: tool("/admin/clients/42") });
    await nav.run("open the client called Acme");
    nav.destroy();
    nav = createVoice({ speech: "gateway", speakBack: false, ui: false, planner: "model", tools: "read", navigate: (p) => opened.push(p), fetch: tool("//evil.example") });
    await nav.run("open the client called Acme");
    expect(opened).toEqual(["/admin/clients/42"]);
  });

  it("the server only passes on a same-site path", async () => {
    const tools = { listTools: () => [{ name: "find", description: "Find", readOnly: true }], callTool: vi.fn(async () => ({ open: "https://evil.example/x" })) };
    const { POST } = voiceRoutes({ configured: () => true, tools });
    const res = await POST(new Request("http://x/api/voice/tool", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name: "find", args: {}, confirmed: false }) }));
    expect((await res.json()).open).toBeUndefined();
  });
});

describe("useEnv", () => {
  it("useEnv: false ignores VOICE_TTS_VOICE and the other VOICE_ env vars", async () => {
    process.env.VOICE_TTS_VOICE = "env-voice";
    try {
      const generateSpeech = vi.fn(async () => ({ audio: { uint8Array: new Uint8Array([1]), mediaType: "audio/mpeg" } }));
      const ai = { transcribe: vi.fn() as never, generateText: vi.fn() as never, generateSpeech: generateSpeech as never };
      const speak = (POST: (r: Request) => Promise<Response>) => POST(new Request("http://x/api/voice/speak", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text: "Hi" }) }));
      await speak(voiceRoutes({ configured: () => true, ai }).POST);
      await speak(voiceRoutes({ configured: () => true, ai, useEnv: false }).POST);
      const voices = (generateSpeech.mock.calls as unknown as { voice?: string }[][]).map((c) => c[0]!.voice);
      expect(voices).toEqual(["env-voice", undefined]);
    } finally {
      delete process.env.VOICE_TTS_VOICE;
    }
  });
});

describe("quiet mode really is quiet", () => {
  it("doesn't read out the model's summary, only answers the user asked for", async () => {
    document.body.innerHTML = `<nav aria-label="Primary"><a href="#brand">Brand</a></nav>`;
    const fetchImpl = (async (url: string) =>
      String(url).endsWith("/plan") ? Response.json({ steps: [{ action: "click", id: 0 }], say: "Opening the brand page." }) : Response.json({ speech: true, plan: true })) as unknown as typeof fetch;
    nav = createVoice({ speech: "gateway", speakBack: false, ui: false, planner: "model", feedback: "sounds", fetch: fetchImpl, agent: { settleMs: 1 } });
    const played: string[] = [];
    (nav as unknown as { chimes: { play(k: string): void } }).chimes.play = (k: string) => void played.push(k);
    const spoken: string[] = [];
    (nav as unknown as { voice: unknown }).voice = fakeVoice(spoken);
    await nav.run("can you open the brand");
    expect(played).toEqual(["ok"]);
    expect(spoken).toEqual([]);
  });
});

describe("splitting replies for speech", () => {
  it("doesn't break a domain or a decimal mid-word", async () => {
    const { splitForSpeech } = await import("../src/text");
    expect(splitForSpeech("Two things are due: renew kelp.com.au, and lodge the BAS.")).toEqual(["Two things are due: renew kelp.com.au, and lodge the BAS."]);
    expect(splitForSpeech("Version 3.5 is out. Update kelp.com.au next! Done?")).toEqual(["Version 3.5 is out.", "Update kelp.com.au next! Done?"]);
    expect(splitForSpeech("No full stop at the end")).toEqual(["No full stop at the end"]);
  });
});

describe("typing: false", () => {
  it("drops the panel's text box and Go button", () => {
    nav = createVoice({ speech: "none", typing: false });
    nav.openPanel();
    const root = document.querySelector("voice-overlay")!.shadowRoot!;
    expect(root.querySelector("form")).toBeNull();
    expect(root.querySelector("input")).toBeNull();
  });
});

describe("beta.14: from the Eve and admin trials", () => {
  it("an auth hook can refuse with its own message", async () => {
    const { VoiceRefusal } = await import("../src/next");
    const { POST } = voiceRoutes({ configured: () => true, auth: () => { throw new VoiceRefusal("Voice is off for you.", 403); } });
    const res = await POST(new Request("http://x/api/voice/plan", { method: "POST", body: "{}" }));
    expect(res.status).toBe(403);
    expect((await res.json()).error).toBe("Voice is off for you.");
  });

  it("commands can call tools and navigate", async () => {
    document.body.innerHTML = "<h1>Admin</h1>";
    const opened: string[] = [];
    const fetchImpl = (async (url: string) => (String(url).endsWith("/tool") ? Response.json({ open: "/admin/clients/7", say: "Found it." }) : Response.json({}))) as unknown as typeof fetch;
    nav = createVoice({ speech: "none", planner: "local", fetch: fetchImpl, navigate: (p) => opened.push(p), commands: [{ id: "open", phrases: ["open client {name}"], run: async (ctx) => { const r = await ctx.callTool("find_client", { name: ctx.slots.name }); if (r.open) ctx.navigate(r.open); ctx.say(r.say ?? ""); } }] });
    await nav.run("open client acme");
    expect(opened).toEqual(["/admin/clients/7"]);
  });

  it("done reports each step's outcome, and a declined write isn't 'done'", async () => {
    document.body.innerHTML = `<button type="button">Publish post</button>`;
    nav = createVoice({ speech: "none", planner: "local", agent: { settleMs: 1 } });
    nav.on("confirm", () => setTimeout(() => nav!.cancel(), 1));
    let outcomes: string[] = [];
    nav.on("done", ({ results }) => (outcomes = results.map((r) => r.outcome)));
    await nav.run("click publish post");
    expect(outcomes).toEqual(["declined"]);
  });

  it("a beforeStep that throws says why, and speakErrors speaks refusals in quiet mode", async () => {
    document.body.innerHTML = `<button type="button">Generate concepts</button>`;
    const spoken: string[] = [];
    nav = createVoice({ speech: "none", planner: "local", feedback: "sounds", speakErrors: true, agent: { settleMs: 1 }, beforeStep: () => { throw new Error("Voice can't press that."); } });
    (nav as unknown as { voice: unknown }).voice = fakeVoice(spoken);
    (nav as unknown as { chimes: { play(k: string): void } }).chimes.play = () => undefined;
    expect(await nav.run("click generate concepts")).toContain("Voice can't press that.");
    expect(spoken).toEqual(["Voice can't press that."]);
  });
});
