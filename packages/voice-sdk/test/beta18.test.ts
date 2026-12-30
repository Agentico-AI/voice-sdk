// @vitest-environment jsdom
// Fixes from Rob's Launcha testing (30 Dec 2026).
import { afterEach, describe, expect, it } from "vitest";
import { createVoice, type VoiceController } from "../src";
import { assess } from "../src/safety";
import { snapshot } from "../src/snapshot";

let nav: VoiceController | undefined;
afterEach(() => {
  nav?.destroy();
  nav = undefined;
  document.body.innerHTML = "";
});

const dialog = (inner: string) => {
  document.body.innerHTML = `<div role="dialog" aria-label="Add a domain"><form>${inner}<button type="submit">Add domain</button><button type="button">Cancel</button></form></div>`;
};

describe("dialog buttons", () => {
  it("Cancel in a dialog never needs a yes, even with cancel as a risk word", () => {
    dialog(`<label>Domain <input name="d"></label>`);
    const cancel = snapshot().controls.find((c) => c.name === "Cancel")!;
    expect(assess({ action: "click", id: cancel.id }, cancel, { riskWords: ["cancel"] })).toBe("safe");
  });

  it("refuses to submit a dialog whose text fields are all empty", async () => {
    dialog(`<label>Domain <input name="d" placeholder="example.com.au"></label>`);
    nav = createVoice({ speech: "none", planner: "local", ui: false, feedback: "sounds" });
    const errors: string[] = [];
    nav.on("error", (e) => errors.push(e.message));
    await nav.run("click add domain");
    expect(errors.join(" ")).toMatch(/Say what to put in Domain first/);
  });

  it("says a dropdown's value once in the read-back", async () => {
    dialog(`<label>Domain <input name="d" value="kelp.com.au"></label><button type="button" role="combobox" aria-expanded="false">No venture</button>`);
    nav = createVoice({ speech: "none", planner: "local", ui: false });
    const questions: string[] = [];
    nav.on("confirm", (c) => questions.push(c.question));
    void nav.run("click add domain");
    await new Promise((r) => setTimeout(r, 50));
    expect(questions[0]).toBeDefined();
    expect(questions[0]).not.toMatch(/No venture No venture/);
  });
});

describe("record", () => {
  it("emits one turn per request with the heard text and results", async () => {
    document.body.innerHTML = `<nav aria-label="Primary"><a href="#brand">Brand</a></nav>`;
    nav = createVoice({ speech: "none", planner: "local", ui: false, record: true });
    const turns: unknown[] = [];
    nav.on("turn", (t) => turns.push(t));
    await nav.handleText("open brand");
    expect(turns).toHaveLength(1);
    expect(turns[0]).toMatchObject({ heard: "open brand", said: expect.any(String) });
  });

  it("emits nothing when record is off", async () => {
    document.body.innerHTML = `<nav aria-label="Primary"><a href="#brand">Brand</a></nav>`;
    nav = createVoice({ speech: "none", planner: "local", ui: false });
    const turns: unknown[] = [];
    nav.on("turn", (t) => turns.push(t));
    await nav.handleText("open brand");
    expect(turns).toHaveLength(0);
  });
});
