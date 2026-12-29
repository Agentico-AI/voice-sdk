// @vitest-environment jsdom
// Only what's on screen (Launcha trial, 29 Dec 2026): open dialogs first, tools opt-in, ask before a dialog submit.
import { afterEach, describe, expect, it, vi } from "vitest";
import { assess, createVoice, snapshot, type VoiceController } from "../src";
import { voiceRoutes, type ToolExecutor } from "../src/next";

let nav: VoiceController | undefined;
afterEach(() => {
  nav?.destroy();
  nav = undefined;
  document.body.innerHTML = "";
});

const PAGE = `<main><h1>Domains</h1><button type="button">Add new domain</button><a href="/brand">Brand</a></main>`;
const DIALOG = `<div role="dialog" aria-modal="true" aria-label="Add a domain"><label>Domain <input name="domain"></label><button type="button">Cancel</button><button type="submit">Add domain</button></div>`;

describe("open dialogs come first", () => {
  it("reads only the topmost modal dialog, and names it for the model", () => {
    document.body.innerHTML = PAGE + DIALOG;
    const snap = snapshot();
    expect(snap.controls.map((c) => c.name)).toEqual(["Domain", "Cancel", "Add domain"]);
    expect(snap.dialog).toBe("Add a domain");
    expect(snap.text.split("\n")[0]).toBe('Open dialog "Add a domain". Only its controls can be used.');
  });

  it("treats a Radix-style dialog (everything else aria-hidden) as modal", () => {
    document.body.innerHTML = `<div aria-hidden="true">${PAGE}</div><div role="dialog" aria-label="Add a domain"><button type="button">Cancel</button></div>`;
    expect(snapshot().controls.map((c) => c.name)).toEqual(["Cancel"]);
  });

  it("leaves a non-modal popover alone, and modalScope: false reads the whole page", () => {
    document.body.innerHTML = PAGE + `<div role="dialog" aria-label="Tips"><button type="button">Got it</button></div>`;
    expect(snapshot().controls.map((c) => c.name)).toContain("Add new domain");
    document.body.innerHTML = PAGE + DIALOG;
    expect(snapshot({ modalScope: false }).controls.map((c) => c.name)).toContain("Add new domain");
  });

  it("uses the last modal opened when two are stacked", () => {
    document.body.innerHTML = PAGE + DIALOG + `<div role="alertdialog" aria-modal="true" aria-label="Discard?"><button type="button">Keep editing</button></div>`;
    expect(snapshot().controls.map((c) => c.name)).toEqual(["Keep editing"]);
  });
});

describe("a dialog's submit button needs a yes", () => {
  it("asks for Add or Save in a dialog, but not Cancel or a button on the page", () => {
    document.body.innerHTML = PAGE + DIALOG;
    const all = snapshot({ modalScope: false }).controls;
    const by = (n: string) => all.find((c) => c.name === n)!;
    const click = (n: string) => assess({ action: "click", id: by(n).id }, by(n));
    expect(click("Add domain")).toBe("confirm");
    expect(click("Cancel")).toBe("safe");
    expect(click("Add new domain")).toBe("safe");
    expect(assess({ action: "click", id: by("Add domain").id }, by("Add domain"), { trust: ["Add domain"] })).toBe("safe");
  });

  it("counts a plain button in a dialog form as its submit", () => {
    document.body.innerHTML = `<div role="dialog" aria-modal="true" aria-label="Rename"><form><input aria-label="Name"><button>Go</button></form></div>`;
    const go = snapshot().controls.find((c) => c.name === "Go")!;
    expect(assess({ action: "click", id: go.id }, go)).toBe("confirm");
  });
});

describe("off-screen controls", () => {
  it("skips screen-reader-only and parked controls when there is layout", () => {
    document.body.innerHTML = `<button type="button" id="a">Visible</button><button type="button" id="b">Skip to content</button><button type="button" id="c">Parked</button>`;
    const rect = (x: number, y: number, w: number, h: number) => ({ x, y, left: x, top: y, width: w, height: h, right: x + w, bottom: y + h, toJSON() {} }) as DOMRect;
    const rects: Record<string, DOMRect> = { a: rect(10, 10, 80, 30), b: rect(0, 0, 1, 1), c: rect(-9999, 10, 80, 30) };
    const spy = vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
      return rects[this.id] ?? rect(0, 0, 1024, 768);
    });
    try {
      expect(snapshot().controls.map((c) => c.name)).toEqual(["Visible"]);
    } finally {
      spy.mockRestore();
    }
  });
});

const fakeAi = (output: unknown) => ({
  transcribe: vi.fn() as never,
  generateSpeech: vi.fn() as never,
  generateText: vi.fn(async () => ({ output, usage: {} })) as never,
});
const planReq = (extra: Record<string, unknown> = {}) =>
  new Request("http://x/api/voice/plan", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ utterance: "what's due", page: { title: "t", path: "/" }, controls: "[0] button \"Add\"", commands: [], ...extra }) });

describe("tools are opt-in", () => {
  const tools: ToolExecutor = {
    listTools: vi.fn(() => [
      { name: "whats_due", description: "What's due", readOnly: true },
      { name: "add_domain", description: "Add a domain" },
    ]),
    callTool: vi.fn(),
  };
  const promptOf = (ai: ReturnType<typeof fakeAi>) => ((ai.generateText as unknown as { mock: { calls: { prompt: string }[][] } }).mock.calls[0]![0]!).prompt;

  it("offers no tools unless the page asks, and read only when it asks for read", async () => {
    let ai = fakeAi({ steps: [{ action: "tool", name: "add_domain" }] });
    let { POST } = voiceRoutes({ configured: () => true, ai, tools });
    expect(await (await POST(planReq())).json()).toMatchObject({ steps: [] });
    expect(promptOf(ai)).not.toContain("Tools:");

    ai = fakeAi({ steps: [{ action: "tool", name: "add_domain" }, { action: "tool", name: "whats_due" }] });
    ({ POST } = voiceRoutes({ configured: () => true, ai, tools }));
    const body = await (await POST(planReq({ tools: "read" }))).json();
    expect(body.steps.map((s: { name: string }) => s.name)).toEqual(["whats_due"]);
    expect(promptOf(ai)).toContain("whats_due");
    expect(promptOf(ai)).not.toContain("add_domain");
  });

  it("passes more through, and tells the model what's already done", async () => {
    const ai = fakeAi({ steps: [{ action: "click", id: 0 }], more: true });
    const { POST } = voiceRoutes({ configured: () => true, ai });
    expect(await (await POST(planReq({ done: ['click Add new domain'] }))).json()).toEqual({ steps: [{ action: "click", id: 0 }], more: true });
    expect(promptOf(ai)).toContain("Already done for this request");
    expect(promptOf(ai)).toContain("- click Add new domain");
  });
});

describe("through the page, one step at a time", () => {
  it("opens the dialog, plans again on it, fills it, and asks before Add", async () => {
    document.body.innerHTML = PAGE;
    document.querySelector("button")!.addEventListener("click", () => document.body.insertAdjacentHTML("beforeend", DIALOG));
    const bodies: Record<string, unknown>[] = [];
    const plans = [
      { steps: [{ action: "click", id: 1 }], more: true },
      { steps: [{ action: "type", id: 0, value: "coffeeshop.com.au" }, { action: "click", id: 2 }] },
    ];
    const fetchImpl = (async (url: string, init?: RequestInit) => {
      if (String(url).endsWith("/plan")) {
        bodies.push(JSON.parse(String(init!.body)));
        return Response.json(plans.shift() ?? { steps: [] });
      }
      return Response.json({ speech: true, plan: true, tools: false });
    }) as unknown as typeof fetch;
    nav = createVoice({ speech: "gateway", speakBack: false, ui: false, planner: "model", fetch: fetchImpl, agent: { settleMs: 5 } });
    const asked: string[] = [];
    nav.on("confirm", ({ question }) => (asked.push(question), setTimeout(() => nav!.confirm(), 1)));
    let submitted = "";
    await new Promise((r) => setTimeout(r, 0));
    document.body.addEventListener("click", (e) => {
      if ((e.target as Element).matches("[role=dialog] button[type=submit]")) submitted = (document.querySelector("input[name=domain]") as HTMLInputElement).value;
    });
    await nav.run("add domain coffeeshop.com.au");
    expect(bodies).toHaveLength(2);
    expect(bodies[0]!.tools).toBe("none");
    expect(bodies[1]!.done).toEqual(["click Add new domain"]);
    expect(String(bodies[1]!.controls)).toContain('Open dialog "Add a domain"');
    expect(asked).toHaveLength(1);
    expect(asked[0]).toMatch(/Add domain/);
    expect(submitted).toBe("coffeeshop.com.au");
  });

  it("stops after three rounds even if the model keeps asking for more", async () => {
    document.body.innerHTML = `<button type="button">Next</button>`;
    let plans = 0;
    const fetchImpl = (async (url: string) => (String(url).endsWith("/plan") ? (plans++, Response.json({ steps: [{ action: "click", id: 0 }], more: true })) : Response.json({ speech: true, plan: true }))) as unknown as typeof fetch;
    nav = createVoice({ speech: "gateway", speakBack: false, ui: false, planner: "model", fetch: fetchImpl, agent: { settleMs: 1 } });
    await nav.run("keep going");
    expect(plans).toBe(3);
  });
});

describe("beforeSpeak", () => {
  it("sees the whole reply, and can change it or keep quiet", async () => {
    document.body.innerHTML = `<button type="button">Generate concepts</button>`;
    const seen: string[] = [];
    const spoken: string[] = [];
    let mode: "change" | "quiet" = "change";
    nav = createVoice({ speech: "none", planner: "local", agent: { settleMs: 1 }, beforeSpeak: (t) => (seen.push(t), mode === "change" ? "Done." : false) });
    (nav as unknown as { voice: unknown }).voice = { kind: "browser", unlock() {}, cancel() {}, speak: async (t: string) => (spoken.push(t), true) };
    await nav.run("click generate concepts");
    mode = "quiet";
    await nav.run("click generate concepts");
    expect(seen).toHaveLength(2);
    expect(spoken).toEqual(["Done."]);
  });
});
