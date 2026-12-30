import { VoiceController, type VoiceOptions } from "./controller";
import type { Command, VoiceState, SpeechMode } from "./types";

/**
 * <voice-button speech="browser" endpoint="/api/voice" agent="on" lang="en-AU" mode="push" talk-key="V" toggle-key="Alt+V"></voice-button>
 * Works anywhere that renders DOM: plain HTML, Vue, Svelte, Angular, Tauri, Leptos, Yew, Dioxus.
 * Set `.commands` from JS to add registered commands. The instance is `.voice`.
 */

const BaseElement: typeof HTMLElement = typeof HTMLElement === "undefined" ? (class {} as unknown as typeof HTMLElement) : HTMLElement;

const BUTTON_CSS = `
:host { display: inline-block; }
button { font: 600 14px/1 var(--voice-font, system-ui, sans-serif); display: inline-flex; align-items: center; gap: 8px;
  padding: 10px 16px; border-radius: 999px; cursor: pointer; border: 1px solid var(--voice-border, #2c3a3d);
  background: var(--voice-button-bg, #f4f4f2); color: var(--voice-button-fg, #121a1c); }
button[aria-pressed="true"] { background: var(--voice-danger, #e5484d); color: #fff; border-color: transparent; }
button:focus-visible { outline: 2px solid var(--voice-accent, #f4f4f2); outline-offset: 2px; }
svg { width: 16px; height: 16px; }
`;
const MIC_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg>';

export class VoiceButtonElement extends BaseElement {
  static observedAttributes = ["speech", "endpoint", "agent", "lang", "label", "mode", "hotkey", "talk-key", "toggle-key", "preset"];
  voice?: VoiceController;
  private _commands: Command[] = [];
  private button?: HTMLButtonElement;
  private off: (() => void)[] = [];

  get commands(): Command[] {
    return this._commands;
  }

  set commands(list: Command[]) {
    this._commands = list;
    this.voice?.setCommands(list);
  }

  /** Extra options that attributes can't express (fetch, trust lists, readOnlyTools...). */
  options: VoiceOptions = {};

  connectedCallback(): void {
    if (!this.shadowRoot) {
      const root = this.attachShadow({ mode: "open" });
      const style = document.createElement("style");
      style.textContent = BUTTON_CSS;
      const button = document.createElement("button");
      button.type = "button";
      button.setAttribute("aria-pressed", "false");
      button.innerHTML = `${MIC_SVG}<span></span>`;
      button.addEventListener("click", () => {
        if (!this.instance().push) void this.toggle();
      });
      // Push-to-talk: hold the button (pointer, Space or Enter) while you talk.
      const down = (e: Event) => {
        if (!this.instance().push) return;
        e.preventDefault();
        void this.instance().pushStart().then(() => this.render());
      };
      const up = () => {
        if (this.voice?.push) this.voice.pushEnd();
      };
      button.addEventListener("pointerdown", down);
      for (const t of ["pointerup", "pointercancel", "pointerleave"]) button.addEventListener(t, up);
      button.addEventListener("keydown", (e) => {
        if ((e.key === " " || e.key === "Enter") && !e.repeat) down(e);
      });
      button.addEventListener("keyup", (e) => {
        if (e.key === " " || e.key === "Enter") up();
      });
      root.append(style, button);
      this.button = button;
    }
    this.instance(); // so the hotkey works before the first press
    this.render();
  }

  disconnectedCallback(): void {
    this.off.forEach((f) => f());
    this.off = [];
    this.voice?.destroy();
    this.voice = undefined;
  }

  attributeChangedCallback(): void {
    if (this.voice) {
      this.off.forEach((f) => f());
      this.off = [];
      this.voice.destroy();
      this.voice = undefined;
      if (this.isConnected) this.instance();
    }
    this.render();
  }

  private instance(): VoiceController {
    if (this.voice) return this.voice;
    const agentAttr = this.getAttribute("agent");
    // Attributes win, but only when set: an unset endpoint must not override the default.
    const fromAttrs: VoiceOptions = {};
    const speech = this.getAttribute("speech") as SpeechMode | null;
    if (speech) fromAttrs.speech = speech;
    const preset = this.getAttribute("preset") as VoiceOptions["preset"] | null;
    if (preset) fromAttrs.preset = preset;
    const endpoint = this.getAttribute("endpoint");
    if (endpoint) fromAttrs.endpoint = endpoint;
    const lang = this.getAttribute("lang");
    if (lang) fromAttrs.lang = lang;
    if (agentAttr === "off") fromAttrs.agent = false;
    const mode = this.getAttribute("mode");
    if (mode === "push" || mode === "handsfree") fromAttrs.mode = mode;
    const hotkey = this.getAttribute("hotkey");
    if (hotkey) fromAttrs.hotkey = hotkey === "off" ? false : hotkey;
    const talkKey = this.getAttribute("talk-key");
    if (talkKey) fromAttrs.talkKey = talkKey === "off" ? false : talkKey;
    const toggleKey = this.getAttribute("toggle-key");
    if (toggleKey) fromAttrs.toggleKey = toggleKey === "off" ? false : toggleKey;
    const nav = new VoiceController({ ...this.options, ...fromAttrs, commands: this._commands.length ? this._commands : this.options.commands });
    this.off.push(nav.on("state", (s) => this.render(s)), nav.on("mic", () => this.render()));
    this.voice = nav;
    return nav;
  }

  /** Open the panel to type a command, without the mic. */
  openPanel(): void {
    this.instance().openPanel();
  }

  async toggle(): Promise<void> {
    const nav = this.instance();
    if (nav.listening) nav.stop();
    else await nav.start();
    this.render();
  }

  private render(state?: VoiceState): void {
    if (!this.button) return;
    const on = !!this.voice?.listening;
    this.button.setAttribute("aria-pressed", String(on));
    // The visible text is the accessible name; aria-pressed says whether it's on.
    const push = !!this.voice?.push;
    const label = push ? (this.getAttribute("label") ?? "Hold to talk") : on ? "Stop voice control" : (this.getAttribute("label") ?? "Start voice control");
    if (push) this.button.removeAttribute("aria-pressed");
    if (push && this.voice?.hotkeyLabel) this.button.setAttribute("aria-keyshortcuts", this.voice.hotkeyLabel);
    else this.button.removeAttribute("aria-keyshortcuts");
    (this.button.querySelector("span") as HTMLElement).textContent = label;
    this.button.dataset.state = state ?? this.voice?.state ?? "idle";
  }
}

export function defineVoiceElement(tag = "voice-button"): void {
  if (typeof customElements === "undefined" || customElements.get(tag)) return;
  customElements.define(tag, class extends VoiceButtonElement {});
}
