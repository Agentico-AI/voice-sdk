import type { VoiceState } from "./types";

/**
 * The on-screen part: a mic indicator that is always visible while the mic is open, captions,
 * the confirm card, a typed-command box and a highlight over the element being used.
 * Lives in a Shadow DOM so the app's CSS can't break it, and it is skipped by the snapshot.
 * Theme with CSS variables on the host: --voice-bg, --voice-fg, --voice-muted,
 * --voice-accent, --voice-highlight (the ring round what it's about to press), --voice-danger,
 * --voice-radius, --voice-font.
 */

const CSS = `
:host { all: initial; }
.panel { position: fixed; right: var(--voice-offset-x, 16px); bottom: var(--voice-offset-y, 16px); pointer-events: auto; z-index: 2147483646; width: min(360px, calc(100vw - 32px));
  font: 14px/1.4 var(--voice-font, system-ui, sans-serif); color: var(--voice-fg, #f4f4f2);
  background: var(--voice-bg, #121a1c); border: 1px solid var(--voice-border, #2c3a3d); border-radius: var(--voice-radius, 14px);
  box-shadow: 0 10px 40px rgba(0,0,0,.35); padding: 12px; display: grid; gap: 8px; }
.panel[data-pos$="left"] { right: auto; left: var(--voice-offset-x, 16px); }
.panel[data-pos^="top"] { bottom: auto; top: var(--voice-offset-y, 16px); }
.panel[hidden] { display: none; }
.row { display: flex; align-items: center; gap: 8px; justify-content: space-between; }
.pill { display: inline-flex; align-items: center; gap: 8px; font-weight: 600; }
.dot { width: 10px; height: 10px; border-radius: 50%; background: var(--voice-muted, #8a9799); }
.mic-on .dot { background: var(--voice-danger, #e5484d); box-shadow: 0 0 0 0 rgba(229,72,77,.6); animation: pulse 1.6s infinite; }
.mic-on.asleep .dot { background: var(--voice-muted, #8a9799); box-shadow: none; animation: none; }
@keyframes pulse { 0% { box-shadow: 0 0 0 0 rgba(229,72,77,.6);} 70% { box-shadow: 0 0 0 8px rgba(229,72,77,0);} 100% { box-shadow: 0 0 0 0 rgba(229,72,77,0);} }
@media (prefers-reduced-motion: reduce) { .mic-on .dot { animation: none; } .hl { transition: none !important; } }
.level { display: inline-flex; gap: 2px; align-items: flex-end; height: 12px; }
.level i { width: 3px; background: currentColor; opacity: .3; height: 30%; border-radius: 1px; }
.level i.on { opacity: 1; height: 100%; }
.heard { color: var(--voice-muted, #b5c0c2); font-style: italic; min-height: 0; }
.heard:empty, .msg:empty { display: none; }
.msg { white-space: pre-wrap; }
.bar { height: 6px; margin-top: 8px; border-radius: 3px; background: rgba(255,255,255,.14); overflow: hidden; }
.bar > i { display: block; height: 100%; width: 0; background: var(--voice-accent, #f4f4f2); transition: width .2s; }
.bar.busy > i { width: 30%; animation: slide 1.2s infinite ease-in-out; }
@keyframes slide { from { transform: translateX(-100%); } to { transform: translateX(340%); } }
@media (prefers-reduced-motion: reduce) { .bar.busy > i { animation: none; width: 100%; opacity: .5; } }
.err { color: var(--voice-danger, #ff8b8e); }
button { font: inherit; font-weight: 600; border-radius: 999px; padding: 6px 14px; cursor: pointer;
  border: 1px solid var(--voice-border, #2c3a3d); background: transparent; color: inherit; }
button.primary { background: var(--voice-accent, #f4f4f2); color: var(--voice-bg, #121a1c); border-color: transparent; }
button.danger { border-color: var(--voice-danger, #e5484d); color: var(--voice-danger, #ff8b8e); }
button:focus-visible, input:focus-visible { outline: 2px solid var(--voice-accent, #f4f4f2); outline-offset: 2px; }
.confirm { display: flex; gap: 8px; justify-content: flex-end; }
.confirm[hidden], .stop[hidden] { display: none; }
form { display: flex; gap: 6px; }
input { flex: 1; font: inherit; color: inherit; background: transparent; border: 1px solid var(--voice-border, #2c3a3d); border-radius: 999px; padding: 6px 12px; }
.hl { position: fixed; z-index: 2147483645; pointer-events: none; border: 2px solid var(--voice-highlight, var(--voice-accent, #f4f4f2));
  border-radius: 8px; box-shadow: 0 0 0 4px rgba(244,244,242,.18); transition: all .15s ease; }
.hl[hidden] { display: none; }
.sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
`;

const raf = (cb: () => void): number => (typeof requestAnimationFrame === "function" ? requestAnimationFrame(cb) : (setTimeout(cb, 16) as unknown as number));
const caf = (id: number): void => (typeof cancelAnimationFrame === "function" ? cancelAnimationFrame(id) : clearTimeout(id));

const LABEL: Record<VoiceState, string> = {
  idle: "Ready",
  listening: "Listening",
  hearing: "Hearing you",
  transcribing: "Got it",
  thinking: "Working it out",
  confirming: "Waiting for your OK",
  acting: "Doing it",
  speaking: "Speaking",
};

export interface OverlayHandlers {
  onText: (text: string) => void;
  onStop: () => void;
  onConfirm: () => void;
  onCancel: () => void;
  onClose: () => void;
}

export type OverlayPosition = "bottom-right" | "bottom-left" | "top-right" | "top-left";

export class Overlay {
  readonly host: HTMLElement;
  private root: ShadowRoot;
  private panel: HTMLElement;
  private pill: HTMLElement;
  private stateEl: HTMLElement;
  private levelEl: HTMLElement;
  private heardEl: HTMLElement;
  private msgEl: HTMLElement;
  private barEl!: HTMLElement;
  private confirmEl: HTMLElement;
  private stopBtn: HTMLButtonElement;
  private input: HTMLInputElement;
  private hl: HTMLElement;
  private live: HTMLElement;
  private hlTarget?: Element;
  private returnFocus?: HTMLElement;
  private raf = 0;

  constructor(
    private readonly handlers: OverlayHandlers,
    doc: Document = document,
    position: OverlayPosition = "bottom-right",
    private readonly placeholder = "Or type: open brand",
    private readonly typing = true,
  ) {
    this.host = doc.createElement("voice-overlay");
    this.host.setAttribute("data-voice", "off");
    // Keep the panel's clicks and focus to itself, so an open dialog in the app (Radix, shadcn,
    // Headless UI, MUI) doesn't take a click in the voice panel as a click outside and close.
    for (const type of ["pointerdown", "mousedown", "touchstart", "focusin"]) this.host.addEventListener(type, (e) => e.stopPropagation());
    // A modal dialog's focus trap (Radix FocusScope, focus-trap) pulls focus back when it moves
    // outside the dialog. Hide that one focusout, the move into the voice panel, from the dialog.
    this.doc = doc;
    doc.addEventListener("focusout", this.keepFocus, true);
    // Modal dialogs also aria-hide everything else; the panel the user opened stays readable.
    this.unhide = new ((doc.defaultView as (Window & typeof globalThis) | null)?.MutationObserver ?? MutationObserver)(() => {
      if (this.host.getAttribute("aria-hidden") === "true") this.host.removeAttribute("aria-hidden");
      if (this.host.hasAttribute("inert")) this.host.removeAttribute("inert");
    });
    this.unhide.observe(this.host, { attributes: true, attributeFilter: ["aria-hidden", "inert"] });
    this.root = this.host.attachShadow({ mode: "open" });
    const win = doc.defaultView as (Window & typeof globalThis) | null;
    if (win && "adoptedStyleSheets" in this.root && typeof win.CSSStyleSheet === "function" && "replaceSync" in win.CSSStyleSheet.prototype) {
      const sheet = new win.CSSStyleSheet();
      sheet.replaceSync(CSS);
      this.root.adoptedStyleSheets = [sheet];
    } else {
      const style = doc.createElement("style");
      style.textContent = CSS;
      this.root.append(style);
    }
    const h = (tag: string, attrs: Record<string, string> = {}, text?: string) => {
      const el = doc.createElement(tag);
      for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
      if (text) el.textContent = text;
      return el;
    };

    this.panel = h("section", { class: "panel", role: "region", "aria-label": "Voice control", "data-pos": position, hidden: "" });
    const top = h("div", { class: "row" });
    this.pill = h("span", { class: "pill" });
    this.pill.append(h("span", { class: "dot", "aria-hidden": "true" }));
    this.stateEl = h("span", {}, "Ready");
    this.levelEl = h("span", { class: "level", "aria-hidden": "true" });
    for (let i = 0; i < 5; i++) this.levelEl.append(h("i"));
    this.pill.append(this.stateEl, this.levelEl);
    const right = h("span", { class: "row" });
    this.stopBtn = h("button", { type: "button", class: "stop", hidden: "" }, "Stop") as HTMLButtonElement;
    this.stopBtn.addEventListener("click", () => handlers.onStop());
    const close = h("button", { type: "button", "aria-label": "Close voice control" }, "Close") as HTMLButtonElement;
    close.addEventListener("click", () => handlers.onClose());
    right.append(this.stopBtn, close);
    top.append(this.pill, right);

    this.heardEl = h("div", { class: "heard" });
    this.msgEl = h("div", { class: "msg", id: "voice-msg" });
    this.barEl = h("div", { class: "bar", role: "progressbar", "aria-label": "Getting voice ready", "aria-valuemin": "0", "aria-valuemax": "100", hidden: "" });
    this.barEl.append(h("i"));
    this.confirmEl = h("div", { class: "confirm", role: "group", "aria-label": "Confirm this step", hidden: "" });
    const no = h("button", { type: "button" }, "Cancel") as HTMLButtonElement;
    const yes = h("button", { type: "button", class: "primary" }, "Confirm") as HTMLButtonElement;
    no.addEventListener("click", () => handlers.onCancel());
    yes.addEventListener("click", () => handlers.onConfirm());
    this.confirmEl.append(no, yes);

    const form = h("form", { "aria-label": "Type a command" });
    this.input = h("input", { type: "text", placeholder: this.placeholder, "aria-label": "Type a command", autocomplete: "off" }) as HTMLInputElement;
    const go = h("button", { type: "submit" }, "Go");
    form.append(this.input, go);
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      const text = this.input.value.trim();
      if (!text) return;
      this.input.value = "";
      handlers.onText(text);
    });

    this.live = h("div", { class: "sr", "aria-live": "polite" });
    this.panel.append(top, this.heardEl, this.msgEl, this.barEl, this.confirmEl, ...(this.typing ? [form] : []), this.live);
    this.hl = h("div", { class: "hl", hidden: "", "aria-hidden": "true" });
    this.root.append(this.panel, this.hl);
    (doc.body ?? doc.documentElement).append(this.host);
  }

  get shadow(): ShadowRoot {
    return this.root;
  }

  show(): void {
    this.panel.hidden = false;
  }

  hide(): void {
    this.panel.hidden = true;
    this.highlight(undefined);
  }

  get visible(): boolean {
    return !this.panel.hidden;
  }

  focusInput(): void {
    if (this.typing) this.input.focus();
  }

  setMic(open: boolean): void {
    this.pill.classList.toggle("mic-on", open);
    if (open) this.show();
  }

  /**
   * push: push-to-talk mode with the mic open. Between presses nothing is being recorded, so the
   * panel says "Asleep" (grey dot) and only says "Listening" while the key is held.
   */
  setState(state: VoiceState, micOpen: boolean, push = false): void {
    const waiting = state === "idle" || state === "listening";
    const asleep = micOpen && push && waiting;
    this.pill.classList.toggle("asleep", asleep);
    this.stateEl.textContent = asleep ? "Asleep" : push && state === "hearing" ? "Listening" : state === "idle" ? (micOpen ? "Listening" : "Ready") : LABEL[state];
    this.stopBtn.hidden = !(state === "speaking" || state === "acting" || state === "thinking" || state === "confirming");
    this.live.textContent = this.stateEl.textContent;
  }

  setLevel(level: number): void {
    Array.from(this.levelEl.children).forEach((bar, i) => bar.classList.toggle("on", level >= (i + 1) / 6));
  }

  setHeard(text: string): void {
    this.heardEl.textContent = text ? `"${text}"` : "";
  }

  setMessage(text: string, error = false): void {
    this.msgEl.textContent = text;
    this.msgEl.classList.toggle("err", error);
    if (text) this.live.textContent = text;
  }

  /** A download bar: a fraction 0 to 1, null for "busy, size unknown", undefined to hide it. */
  setProgress(p: number | null | undefined): void {
    this.barEl.hidden = p === undefined;
    this.barEl.classList.toggle("busy", p === null);
    const fill = this.barEl.firstElementChild as HTMLElement;
    if (typeof p === "number") {
      const pct = Math.max(0, Math.min(100, Math.round(p * 100)));
      fill.style.width = `${pct}%`;
      this.barEl.setAttribute("aria-valuenow", String(pct));
    } else {
      fill.style.width = "";
      this.barEl.removeAttribute("aria-valuenow");
    }
  }

  askConfirm(question: string): void {
    this.show();
    this.setMessage(question);
    this.confirmEl.setAttribute("aria-describedby", "voice-msg");
    this.confirmEl.hidden = false;
    const active = this.host.ownerDocument.activeElement;
    this.returnFocus = active instanceof HTMLElement && active !== this.host ? active : undefined;
    // Focus Cancel, not Confirm: a stray Enter must never approve a delete.
    (this.confirmEl.firstElementChild as HTMLButtonElement | null)?.focus();
  }

  endConfirm(): void {
    if (this.confirmEl.hidden) return;
    this.confirmEl.hidden = true;
    const back = this.returnFocus;
    this.returnFocus = undefined;
    if (back?.isConnected) back.focus({ preventScroll: true });
  }

  highlight(el: Element | undefined): void {
    this.hlTarget = el;
    caf(this.raf);
    if (!el) {
      this.hl.hidden = true;
      return;
    }
    const place = () => {
      if (!this.hlTarget) return;
      const r = this.hlTarget.getBoundingClientRect();
      Object.assign(this.hl.style, { left: `${r.left - 4}px`, top: `${r.top - 4}px`, width: `${r.width + 8}px`, height: `${r.height + 8}px` });
      this.hl.hidden = r.width === 0 && r.height === 0;
      this.raf = raf(place);
    };
    place();
  }

  destroy(): void {
    caf(this.raf);
    this.doc?.removeEventListener("focusout", this.keepFocus, true);
    this.unhide?.disconnect();
    this.host.remove();
  }

  private doc?: Document;
  private unhide?: MutationObserver;
  private keepFocus = (e: FocusEvent) => {
    const to = e.relatedTarget as Node | null;
    if (to && (to === this.host || this.host.contains(to))) e.stopPropagation();
  };
}
