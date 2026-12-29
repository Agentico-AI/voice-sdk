// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createVoice, type VoiceController } from "../src";
import { mount, type Fixture } from "./fixtures";

const OPEN_BRAND = "Hey, can you open the brand?";
const BRAND_SCRIPT = "Okay, go to brand concepts, set the creativity to wild, and then let's steer it sporty, funky, and black and red, and then click Generate.";

describe("Launcha acceptance script", () => {
  let fx: Fixture;
  let nav: VoiceController;
  beforeEach(() => {
    fx = mount();
    nav = createVoice({ speech: "none", speakBack: false, planner: "local", agent: { settleMs: 5 } });
  });
  afterEach(() => nav.destroy());

  it("opens Brand from the sidebar on the venture page", async () => {
    expect(fx.page()).toBe("Mission brief");
    const said = await nav.run(OPEN_BRAND);
    expect(fx.page()).toBe("Brand");
    expect(said).toBe("Opened Brand.");
  });

  it("runs the whole Brand concepts sentence with no confirm", async () => {
    await nav.run(OPEN_BRAND);
    const confirms: string[] = [];
    nav.on("confirm", (c) => confirms.push(c.question));
    const steps: string[] = [];
    nav.on("plan", (p) => steps.push(...p.steps.map((s) => `${s.action}:${s.target}${s.value ? `=${s.value}` : ""}`)));
    const said = await nav.run(BRAND_SCRIPT);

    expect(steps).toEqual(["navigate:brand concepts", "set:creativity=wild", "type:Steer it=sporty, funky, black and red", "click:Generate"]);
    expect(confirms).toEqual([]);
    expect(fx.generated).toEqual([{ creativity: "Wild", steer: "sporty, funky, black and red" }]);
    expect(fx.inputEvents).toBeGreaterThan(0);
    expect(document.querySelector("[role=slider]")!.getAttribute("aria-valuenow")).toBe("2");
    expect(said).toBe('Went to Brand concepts, set Creativity to Wild, typed "sporty, funky, black and red" in Steer it and clicked Generate concepts.');
  });

  it("asks before a risky action and does nothing until confirmed", async () => {
    await nav.run(OPEN_BRAND);
    const asked: string[] = [];
    nav.on("confirm", (c) => {
      asked.push(c.question);
      setTimeout(() => {
        expect(fx.deleted).toBe(0);
        nav.confirm();
      }, 10);
    });
    await nav.run("delete the venture");
    expect(asked).toEqual(['Click "Delete venture"?']);
    expect(fx.deleted).toBe(1);
  });

  it("does nothing when a risky action is cancelled, by voice", async () => {
    await nav.run(OPEN_BRAND);
    nav.on("confirm", () => setTimeout(() => void nav.handleText("no"), 5));
    const said = await nav.run("click delete venture");
    expect(fx.deleted).toBe(0);
    expect(said).toContain("didn't do that");
  });

  it("refuses to type into a password field", async () => {
    await nav.run(OPEN_BRAND);
    const said = await nav.run("type hunter2 into password");
    expect(said).toMatch(/don't type into Password/);
    expect(document.querySelector<HTMLInputElement>("input[type=password]")!.value).toBe("");
  });

  it("says when a control is turned off", async () => {
    await nav.run(OPEN_BRAND);
    const said = await nav.run("click generate 5 logos");
    expect(said).toMatch(/turned off/);
  });

  it("runs registered commands before reading the page", async () => {
    const calls: string[] = [];
    nav.registerCommand({ id: "venture", phrases: ["create (a) venture (called {name})"], risk: "safe", run: ({ slots }) => void calls.push(slots.name ?? "") });
    await nav.run("Create a venture called Salt Line Surf");
    expect(calls).toEqual(["Salt Line Surf"]);
  });

  it("asks first for a command marked confirm", async () => {
    let ran = 0;
    nav.registerCommand({ id: "archive", label: "Archive this venture", phrases: ["archive (this) venture"], risk: "confirm", run: () => void ran++ });
    nav.on("confirm", () => setTimeout(() => nav.cancel(), 5));
    await nav.run("archive this venture");
    expect(ran).toBe(0);
  });

  it("stops a plan when Escape is pressed during a confirm", async () => {
    await nav.run(OPEN_BRAND);
    nav.on("confirm", () => setTimeout(() => window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" })), 5));
    await nav.run("delete venture");
    expect(fx.deleted).toBe(0);
  });

  it("shows the overlay with a typed-command box and keeps it out of the snapshot", async () => {
    nav.destroy();
    nav = createVoice({ speech: "none", speakBack: false, planner: "local", agent: { settleMs: 5 } });
    nav.openPanel();
    const host = document.querySelector("voice-overlay")!;
    const input = host.shadowRoot!.querySelector("input")!;
    input.value = "open brand";
    host.shadowRoot!.querySelector("form")!.dispatchEvent(new Event("submit", { cancelable: true }));
    await new Promise((r) => setTimeout(r, 60));
    expect(fx.page()).toBe("Brand");
  });
});
