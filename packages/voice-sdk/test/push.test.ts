// @vitest-environment jsdom
// Push-to-talk and the hotkey.
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createVoice, hotkeyPressed, parseHotkey, type VoiceController } from "../src";

class FakeRecognition {
  static last?: FakeRecognition;
  lang = "";
  continuous = false;
  interimResults = false;
  maxAlternatives = 1;
  running = false;
  starts = 0;
  say = "";
  onresult?: (e: unknown) => void;
  onend?: () => void;
  onerror?: (e: unknown) => void;
  onspeechstart?: () => void;
  constructor() {
    FakeRecognition.last = this;
  }
  start() {
    this.running = true;
    this.starts++;
  }
  stop() {
    if (!this.running) return;
    this.running = false;
    if (this.say) {
      const result = Object.assign([{ transcript: this.say }], { isFinal: true });
      this.say = "";
      this.onresult?.({ resultIndex: 0, results: [result] });
    }
    this.onend?.();
  }
  abort() {
    this.running = false;
  }
}

const key = (type: "keydown" | "keyup", init: KeyboardEventInit) => window.dispatchEvent(new KeyboardEvent(type, { bubbles: true, cancelable: true, ...init }));
const altV = { key: "v", code: "KeyV", altKey: true };
const tick = () => new Promise((r) => setTimeout(r, 10));

let nav: VoiceController | undefined;
beforeEach(() => {
  (window as unknown as { SpeechRecognition: unknown }).SpeechRecognition = FakeRecognition;
});
afterEach(() => {
  nav?.destroy();
  nav = undefined;
  delete (window as unknown as { SpeechRecognition?: unknown }).SpeechRecognition;
});

describe("hotkeys", () => {
  it("matches Alt+V by the physical key, so Option+V on a Mac still counts", () => {
    const h = parseHotkey("Alt+V");
    expect(hotkeyPressed(h, new KeyboardEvent("keydown", { key: "\u221a", code: "KeyV", altKey: true }))).toBe(true);
    expect(hotkeyPressed(h, new KeyboardEvent("keydown", { key: "v", code: "KeyV" }))).toBe(false);
    expect(hotkeyPressed(h, new KeyboardEvent("keydown", { key: "v", code: "KeyV", altKey: true, shiftKey: true }))).toBe(false);
    expect(hotkeyPressed(parseHotkey("Control+Shift+Space"), new KeyboardEvent("keydown", { key: " ", code: "Space", ctrlKey: true, shiftKey: true }))).toBe(true);
  });

  it("in hands-free mode the hotkey turns voice on and off", async () => {
    nav = createVoice({ speech: "browser", speakBack: false, ui: false });
    key("keydown", altV);
    await tick();
    expect(nav.listening).toBe(true);
    key("keyup", altV);
    key("keydown", altV);
    await tick();
    expect(nav.listening).toBe(false);
  });

  it("hotkey: false turns the shortcut off", async () => {
    nav = createVoice({ speech: "browser", speakBack: false, ui: false, hotkey: false });
    key("keydown", altV);
    await tick();
    expect(nav.listening).toBe(false);
  });
});

describe("push-to-talk", () => {
  it("listens only while the key is held, then runs what was said", async () => {
    let ran = 0;
    nav = createVoice({ speech: "browser", speakBack: false, ui: false, mode: "push", agent: false, commands: [{ phrases: ["go home"], run: () => void ran++ }] });
    key("keydown", altV);
    await tick();
    const rec = FakeRecognition.last!;
    expect(nav.listening).toBe(true);
    expect(rec.running).toBe(true);
    rec.say = "go home";
    key("keyup", { key: "Alt", code: "AltLeft" }); // letting go of Alt first still ends the turn
    await tick();
    expect(ran).toBe(1);
    expect(rec.running).toBe(false); // the mic stays open, but nothing is heard until the next hold
    expect(nav.listening).toBe(true);
  });

  it("a quick tap before the mic is ready opens it without listening", async () => {
    nav = createVoice({ speech: "browser", speakBack: false, ui: false, mode: "push" });
    const start = nav.pushStart();
    nav.pushEnd();
    await start;
    expect(nav.listening).toBe(true);
    expect(FakeRecognition.last!.running).toBe(false);
  });

  it("losing focus while holding ends the turn", async () => {
    nav = createVoice({ speech: "browser", speakBack: false, ui: false, mode: "push" });
    key("keydown", altV);
    await tick();
    window.dispatchEvent(new Event("blur"));
    expect(FakeRecognition.last!.running).toBe(false);
  });
});
