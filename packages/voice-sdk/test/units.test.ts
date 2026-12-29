// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import { assess, describe as describeControls, normalise, planLocal, riskOfText, similarity, sliderTarget, snapshot, splitClauses, splitForSpeech, speakableText, tidyTyped, vadStep, freshVad, VAD_DEFAULTS, perform, resolve } from "../src";
import type { Control } from "../src";
import { mount } from "./fixtures";

function brand() {
  const fx = mount();
  (document.querySelector("a[data-slug=brand]") as HTMLAnchorElement).click();
  return fx;
}

describe("snapshot", () => {
  beforeEach(() => void brand());

  it("finds sidebar links by their first line", () => {
    const link = snapshot().controls.find((c) => c.role === "link" && c.label === "Brand");
    expect(link?.name).toBe("Brand TEST Nothing uploaded yet");
    expect(link?.landmark).toBe("navigation: Launch sequence");
  });

  it("reads a Radix-style slider with its ticks and section, no annotations", () => {
    const slider = snapshot().controls.find((c) => c.role === "slider")!;
    expect(slider).toMatchObject({ name: "Creativity", min: 0, max: 2, value: "1", valueText: "Balanced", ticks: ["Safe", "Balanced", "Wild"], section: "Brand concepts" });
  });

  it("names inputs from their label and keeps the placeholder out of the name", () => {
    const steer = snapshot().controls.find((c) => c.role === "textbox" && !c.sensitive)!;
    expect(steer.name).toBe("Steer it (optional)");
    expect(steer.label).toBe("Steer it");
  });

  it("marks password fields sensitive and never shows their value", () => {
    (document.querySelector("input[type=password]") as HTMLInputElement).value = "hunter2";
    const snap = snapshot();
    const pw = snap.controls.find((c) => c.sensitive)!;
    expect(pw.value).toBeUndefined();
    expect(snap.text).not.toContain("hunter2");
    expect(snap.text).toContain('textbox "Password" sensitive');
  });

  it("skips hidden, aria-hidden and data-voice=off parts, and honours deny", () => {
    document.body.insertAdjacentHTML("beforeend", `<button hidden>Ghost</button><div aria-hidden="true"><button>Hidden</button></div><div data-voice="off"><button>Off</button></div><button style="display:none">None</button><div id="admin"><button>Admin thing</button></div>`);
    const names = snapshot({ deny: ["#admin"] }).controls.map((c) => c.name);
    for (const n of ["Ghost", "Hidden", "Off", "None", "Admin thing"]) expect(names).not.toContain(n);
  });

  it("knows a disabled button", () => {
    expect(snapshot().controls.find((c) => c.name === "Generate 5 logos")?.disabled).toBe(true);
  });

  it("describes controls compactly for a model", () => {
    const text = describeControls(snapshot().controls);
    expect(text).toMatch(/slider "Creativity" value=1 \(Balanced\) range 0\.\.2 ticks Safe\|Balanced\|Wild/);
    expect(text).not.toContain("kitesurf gear");
  });
});

describe("planner", () => {
  it("splits the Brand sentence into four clauses and keeps the steer text whole", () => {
    expect(splitClauses("Okay, go to brand concepts, set the creativity to wild, and then let's steer it sporty, funky, and black and red, and then click Generate.")).toEqual([
      "go to brand concepts",
      "set the creativity to wild",
      "steer it sporty, funky, and black and red",
      "click Generate",
    ]);
  });

  it("tidies typed text", () => {
    expect(tidyTyped("sporty, funky, and black and red.")).toBe("sporty, funky, black and red");
  });

  it("splits on 'and' only before a verb", () => {
    expect(splitClauses("type fish and chips into steer it and click generate")).toEqual(["type fish and chips into steer it", "click generate"]);
  });

  it("plans the venture page request", () => {
    mount();
    const plan = planLocal({ utterance: "Hey, can you open the brand?", snapshot: snapshot() });
    expect(plan.steps).toEqual([{ action: "navigate", target: "brand" }]);
    expect(plan.confidence).toBe(1);
  });

  it("prefers the heading for 'go to brand concepts' and the button for 'click generate'", () => {
    brand();
    const snap = snapshot();
    expect(resolve({ action: "navigate", target: "brand concepts" }, snap)?.control.role).toBe("heading");
    expect(resolve({ action: "click", target: "generate" }, snap)?.control.name).toBe("Generate concepts");
  });

  it("reports what it couldn't plan", () => {
    brand();
    const plan = planLocal({ utterance: "open the flux capacitor", snapshot: snapshot() });
    expect(plan.steps).toEqual([]);
    expect(plan.unresolved).toEqual(["open the flux capacitor"]);
    expect(plan.confidence).toBe(0);
  });

  it("matches names loosely but sensibly", () => {
    expect(similarity("brand", "Brand")).toBe(1);
    expect(similarity("concepts", "Brand concepts")).toBeGreaterThan(0.6);
    expect(similarity("logos", "Brand concepts")).toBe(0);
  });
});

describe("safety", () => {
  it("flags risky words and always-confirm words", () => {
    expect(riskOfText("Delete venture")).toBe("always");
    expect(riskOfText("Pay now")).toBe("always");
    expect(riskOfText("Send invoice")).toBe("confirm");
    expect(riskOfText("Publish")).toBe("confirm");
    expect(riskOfText("Generate concepts")).toBe("safe");
  });

  it("isn't fooled by lookalike letters or fullwidth text", () => {
    expect(riskOfText("Dеlete")).toBe("always"); // Cyrillic e
    expect(riskOfText("Ｄｅｌｅｔｅ")).toBe("always"); // fullwidth
    expect(normalise("Créer")).toBe("creer");
  });

  it("doesn't trip on words that merely contain a risk word", () => {
    expect(riskOfText("Postcard designs")).toBe("safe");
    expect(riskOfText("Sendai office")).toBe("safe");
    expect(riskOfText("Paypal-free mode")).toBe("safe");
  });

  it("trust lowers a risky word but never pay or delete", () => {
    const send = { name: "Send to preview", el: document.createElement("button"), role: "button" } as Control;
    const del = { name: "Delete draft", el: document.createElement("button"), role: "button" } as Control;
    expect(assess({ action: "click" }, send, { trust: ["Send to preview"] })).toBe("safe");
    expect(assess({ action: "click" }, del, { trust: ["Delete draft"] })).toBe("always");
  });

  it("treats typing a line break as pressing Enter", () => {
    const box = { name: "Message", el: document.createElement("textarea"), role: "textbox" } as Control;
    expect(assess({ action: "type", value: "hi" }, box)).toBe("safe");
    expect(assess({ action: "type", value: "hi\n" }, box)).toBe("confirm");
  });

  it("confirms a submit button inside a risky form", () => {
    document.body.innerHTML = `<form aria-label="Payment"><button>Continue</button></form>`;
    const c = snapshot().controls.find((x) => x.name === "Continue")!;
    expect(assess({ action: "click" }, c)).toBe("always");
  });
});

describe("executor", () => {
  it("maps spoken slider values", () => {
    const c = { min: 0, max: 2, step: 1, ticks: ["Safe", "Balanced", "Wild"] } as Control;
    expect(sliderTarget(c, "wild")).toEqual({ value: 2, label: "Wild" });
    expect(sliderTarget(c, "safe")).toEqual({ value: 0, label: "Safe" });
    expect(sliderTarget(c, "the max")).toEqual({ value: 2, label: "Wild" });
    const pct = { min: 0, max: 100, step: 5 } as Control;
    expect(sliderTarget(pct, "70%")?.value).toBe(70);
    expect(sliderTarget(pct, "maximum")?.value).toBe(100);
    expect(sliderTarget(pct, "33")?.value).toBe(35);
    expect(sliderTarget(pct, "banana")).toBeUndefined();
  });

  it("sets a native range input and fires input and change", async () => {
    document.body.innerHTML = `<label for="v">Volume</label><input id="v" type="range" min="0" max="10" value="3">`;
    let events = 0;
    const input = document.querySelector("input")!;
    input.addEventListener("input", () => events++);
    input.addEventListener("change", () => events++);
    const c = snapshot().controls[0]!;
    expect(await perform({ action: "set", value: "max" }, c)).toBe("set Volume to 10");
    expect(input.value).toBe("10");
    expect(events).toBe(2);
  });

  it("moves an ARIA slider with keys, one step at a time when needed", async () => {
    brand();
    const thumb = document.querySelector("[role=slider]")!;
    const c = () => snapshot().controls.find((x) => x.role === "slider")!;
    await perform({ action: "set", value: "safe" }, c());
    expect(thumb.getAttribute("aria-valuetext")).toBe("Safe");
    await perform({ action: "set", value: "balanced" }, c());
    expect(thumb.getAttribute("aria-valuetext")).toBe("Balanced");
  });

  it("chooses a select option by its text", async () => {
    document.body.innerHTML = `<label>Stage <select><option value="idea">Idea stage</option><option value="live">Live</option></select></label>`;
    const c = snapshot().controls[0]!;
    await perform({ action: "set", value: "live" }, c);
    expect((document.querySelector("select") as HTMLSelectElement).value).toBe("live");
  });
});

describe("speech helpers", () => {
  it("splits replies into a fast first sentence then bigger pieces", () => {
    const parts = splitForSpeech("First one. Second sentence here. Third.");
    expect(parts[0]).toBe("First one.");
    expect(parts.length).toBe(2);
  });

  it("makes markdown speakable and drops dashes", () => {
    expect(speakableText("**Done** \u2014 see [the brief](/x)")).toBe("Done , see the brief");
  });
});

describe("end-of-turn detection", () => {
  it("starts on voice, ends after about a second of quiet, and drops coughs", () => {
    const v = freshVad();
    let t = 0;
    const frame = (phase: "listening" | "hearing", rms: number) => vadStep(phase, rms, (t += VAD_DEFAULTS.frameMs), v, 0).events.map((e) => e.type);
    expect(frame("listening", 0.2)).toEqual([]);
    expect(frame("listening", 0.2)).toEqual([]);
    expect(frame("listening", 0.2)).toEqual(["start"]);
    for (let i = 0; i < 10; i++) frame("hearing", 0.2);
    let out: string[] = [];
    for (let i = 0; i < 30 && !out.length; i++) out = frame("hearing", 0.001);
    expect(out).toEqual(["end"]);

    const v2 = freshVad();
    t = 0;
    vadStep("listening", 0.2, (t += 50), v2, 0);
    vadStep("listening", 0.2, (t += 50), v2, 0);
    vadStep("listening", 0.2, (t += 50), v2, 0);
    let out2: string[] = [];
    for (let i = 0; i < 30 && !out2.length; i++) out2 = vadStep("hearing", 0.001, (t += 50), v2, 0).events.map((e) => e.type);
    expect(out2).toEqual(["noise"]);
  });

  it("notices talking over a reply", () => {
    const v = freshVad();
    let t = 0;
    let barged = false;
    for (let i = 0; i < 10; i++) barged ||= vadStep("speaking", 0.3, (t += 50), v, t).events.some((e) => e.type === "barge");
    expect(barged).toBe(true);
  });
});
