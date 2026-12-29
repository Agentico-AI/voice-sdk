import { normalise, similarity } from "./text";
import { accessibleName, hiddenSelectFor, listFor } from "./snapshot";
import type { Control, Step } from "./types";

/**
 * Does one step to one control, the way a person would: scroll it into view, focus it, then
 * click, type or press keys. Works with React, Vue and Svelte controlled inputs (native value
 * setter plus input events) and with ARIA sliders such as Radix (keyboard, not attributes).
 */

export class StepError extends Error {
  constructor(
    message: string,
    readonly code: string,
  ) {
    super(message);
  }
}

const MAX_WORDS = new Set(["max", "maximum", "highest", "top", "full", "most", "high", "end", "right", "all the way up", "up"]);
const MIN_WORDS = new Set(["min", "minimum", "lowest", "bottom", "zero", "none", "low", "start", "left", "all the way down", "down", "off"]);
const MID_WORDS = new Set(["middle", "half", "halfway", "medium", "mid", "centre", "center", "default"]);

function snap(value: number, c: Control): number {
  const min = c.min ?? 0;
  const max = c.max ?? 100;
  const step = c.step && c.step > 0 ? c.step : 1;
  const v = Math.round((value - min) / step) * step + min;
  return Math.min(max, Math.max(min, Number(v.toFixed(6))));
}

/** "wild" -> the Wild end, "70%" -> 70 percent along, "max" -> max, "3" -> 3. */
export function sliderTarget(c: Control, spoken: string): { value: number; label: string } | undefined {
  const min = c.min ?? 0;
  const max = c.max ?? 100;
  const said = normalise(spoken).replace(/^(?:the|a|be|on)\s+/, "");
  const ticks = c.ticks;
  const labelFor = (v: number) => {
    if (ticks && ticks.length > 1 && max > min) {
      const idx = Math.round(((v - min) / (max - min)) * (ticks.length - 1));
      return ticks[idx] ?? String(v);
    }
    return String(v);
  };
  if (ticks && ticks.length > 1) {
    let best = { score: 0, idx: -1 };
    ticks.forEach((t, idx) => {
      const s = similarity(said, t);
      if (s > best.score) best = { score: s, idx };
    });
    if (best.score >= 0.6) {
      const value = snap(min + (best.idx * (max - min)) / (ticks.length - 1), c);
      return { value, label: ticks[best.idx]! };
    }
  }
  const pct = /^(\d+(?:\.\d+)?)\s*(?:%|percent|per cent)$/.exec(said);
  if (pct) {
    const value = snap(min + (Number(pct[1]) / 100) * (max - min), c);
    return { value, label: labelFor(value) };
  }
  const n = /^-?\d+(?:\.\d+)?$/.test(said) ? Number(said) : undefined;
  if (n !== undefined) {
    const value = snap(n, c);
    return { value, label: labelFor(value) };
  }
  const words = said.replace(/\b(?:the|setting|level|end|way|position)\b/g, (w) => (w === "end" || w === "way" ? w : "")).trim();
  if (MAX_WORDS.has(said) || MAX_WORDS.has(words) || /\b(?:max|maximum|highest|all the way up)\b/.test(said)) return { value: max, label: labelFor(max) };
  if (MIN_WORDS.has(said) || MIN_WORDS.has(words) || /\b(?:min|minimum|lowest|all the way down)\b/.test(said)) return { value: min, label: labelFor(min) };
  if (MID_WORDS.has(said) || MID_WORDS.has(words)) {
    const value = snap((min + max) / 2, c);
    return { value, label: labelFor(value) };
  }
  return undefined;
}

function currentNumber(el: Element): number | undefined {
  const raw = el instanceof HTMLInputElement ? el.value : el.getAttribute("aria-valuenow");
  const n = raw == null ? NaN : Number(raw);
  return Number.isFinite(n) ? n : undefined;
}

/** Set a value so frameworks that track it (React's value tracker) see the change. */
export function setNativeValue(el: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement, value: string): void {
  const proto = Object.getPrototypeOf(el) as object;
  const setter = Object.getOwnPropertyDescriptor(proto, "value")?.set;
  if (setter) setter.call(el, value);
  else el.value = value;
}

function fire(el: Element, type: "input" | "change", data?: string): void {
  const win = el.ownerDocument.defaultView;
  const Ev = type === "input" && win && "InputEvent" in win ? (win as unknown as { InputEvent: typeof InputEvent }).InputEvent : (win?.Event ?? Event);
  el.dispatchEvent(new Ev(type, { bubbles: true, cancelable: false, ...(type === "input" ? { inputType: "insertText", data } : {}) } as EventInit));
}

export function pressKey(el: Element, key: string): void {
  const win = el.ownerDocument.defaultView;
  const KE = (win as unknown as { KeyboardEvent: typeof KeyboardEvent } | null)?.KeyboardEvent ?? KeyboardEvent;
  const code = key.length === 1 ? `Key${key.toUpperCase()}` : key;
  el.dispatchEvent(new KE("keydown", { key, code, bubbles: true, cancelable: true }));
  el.dispatchEvent(new KE("keyup", { key, code, bubbles: true, cancelable: true }));
}

function reducedMotion(el: Element): boolean {
  return !!el.ownerDocument.defaultView?.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
}

export function reveal(el: Element, block: ScrollLogicalPosition = "center"): void {
  const e = el as HTMLElement;
  if (typeof e.scrollIntoView === "function") e.scrollIntoView({ block, behavior: reducedMotion(el) ? "auto" : "smooth" });
}

function focus(el: Element): void {
  const e = el as HTMLElement;
  if (typeof e.focus === "function") e.focus({ preventScroll: true });
}

const tick = () => new Promise<void>((r) => setTimeout(r, 0));

async function setSlider(c: Control, spoken: string, live: () => boolean): Promise<string> {
  const target = sliderTarget(c, spoken);
  if (!target) throw new StepError(`I couldn't tell what "${spoken}" means for ${c.label}.`, "bad_value");
  const el = c.el;
  reveal(el);
  focus(el);
  if (el instanceof HTMLInputElement) {
    setNativeValue(el, String(target.value));
    fire(el, "input");
    fire(el, "change");
    return `set ${c.label} to ${target.label}`;
  }
  // ARIA slider: setting aria-valuenow does nothing, so use the keys a keyboard user would.
  const max = c.max ?? 100;
  const min = c.min ?? 0;
  if (target.value >= max) pressKey(el, "End");
  else if (target.value <= min) pressKey(el, "Home");
  await tick();
  for (let i = 0; i < 200; i++) {
    if (!live()) throw new StepError("Stopped.", "cancelled");
    const now = currentNumber(el);
    if (now === undefined || Math.abs(now - target.value) < 1e-9) break;
    pressKey(el, now < target.value ? "ArrowRight" : "ArrowLeft");
    await tick();
    if (currentNumber(el) === now) break; // the slider ignored the key
  }
  const final = currentNumber(el);
  if (final !== undefined && Math.abs(final - target.value) > 1e-9) throw new StepError(`${c.label} didn't move to ${target.label}.`, "slider_stuck");
  return `set ${c.label} to ${target.label}`;
}

async function typeInto(c: Control, text: string): Promise<string> {
  if (c.sensitive) throw new StepError(`I don't type into ${c.label}. Please do that one yourself.`, "sensitive");
  const el = c.el as HTMLElement;
  reveal(el);
  focus(el);
  if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) {
    setNativeValue(el, text);
    fire(el, "input", text);
    fire(el, "change");
  } else if (el.isContentEditable || el.getAttribute("contenteditable") != null) {
    el.textContent = text;
    fire(el, "input", text);
  } else {
    throw new StepError(`${c.label} isn't a text field.`, "not_text");
  }
  return `typed "${text}" in ${c.label}`;
}

function chooseOption(c: Control, spoken: string): string {
  const sel = c.el as HTMLSelectElement;
  let best = { score: 0, opt: undefined as HTMLOptionElement | undefined };
  for (const opt of Array.from(sel.options)) {
    const s = Math.max(similarity(spoken, opt.textContent ?? ""), similarity(spoken, opt.value));
    if (s > best.score) best = { score: s, opt };
  }
  if (!best.opt || best.score < 0.5) throw new StepError(`${c.label} has no "${spoken}" option.`, "bad_value");
  reveal(sel);
  focus(sel);
  setNativeValue(sel, best.opt.value);
  fire(sel, "input");
  fire(sel, "change");
  return `chose ${best.opt.textContent?.trim()} in ${c.label}`;
}

function bestOption<T>(spoken: string, items: T[], text: (t: T) => string[]): T | undefined {
  let best = { score: 0, item: undefined as T | undefined };
  for (const it of items) {
    const s = Math.max(...text(it).map((t) => similarity(spoken, t)));
    if (s > best.score) best = { score: s, item: it };
  }
  return best.score >= 0.5 ? best.item : undefined;
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** The open listbox for a custom dropdown: the one it controls, or the newest visible one. */
function openList(el: Element): Element | undefined {
  const own = listFor(el);
  if (own) return own;
  const lists = Array.from(el.ownerDocument.querySelectorAll("[role=listbox]")).filter((l) => !l.closest("[hidden],[aria-hidden='true']") && l.querySelector("[role=option]"));
  return lists[lists.length - 1];
}

/** Pick a choice in a custom dropdown the way a person does: open it, click the option. */
async function chooseCustom(c: Control, spoken: string, live: () => boolean): Promise<string> {
  let el = c.el as HTMLElement;
  const doc = el.ownerDocument;
  const hiddenBefore = hiddenSelectFor(el); // look it up now: the trigger may be swapped out when opened
  // Some apps draw a stand-in until first opened, then mount the real trigger. Follow it.
  const current = (): HTMLElement => {
    if (el.isConnected) return el;
    const active = doc.activeElement as HTMLElement | null;
    const fresh =
      (active?.getAttribute("role") === "combobox" ? active : null) ??
      (c.testId ? Array.from(doc.querySelectorAll<HTMLElement>("[data-testid]")).find((x) => x.getAttribute("data-testid") === c.testId) : undefined) ??
      (el.id ? doc.getElementById(el.id) : null) ??
      Array.from(doc.querySelectorAll<HTMLElement>("[role=combobox]")).find((x) => normalise(accessibleName(x)) === normalise(c.name)) ??
      null;
    if (fresh) el = fresh;
    return el;
  };
  const listNow = () => {
    const e = current();
    return e.getAttribute("aria-expanded") === "false" ? undefined : openList(e);
  };
  reveal(el);
  focus(el);
  let list = el.getAttribute("aria-expanded") === "true" ? openList(el) : undefined;
  if (!list) {
    el.click();
    for (let i = 0; i < 10 && !(list = listNow()); i++) await wait(50);
  }
  if (!list) {
    // Some open on a key instead of a click.
    const e = current();
    focus(e);
    e.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", code: "Enter", bubbles: true, cancelable: true }));
    for (let i = 0; i < 10 && !(list = openList(current())); i++) await wait(50);
  }
  if (!live()) return "";
  if (!list) {
    // Last resort: the hidden native select, which many libraries listen to.
    const hidden = hiddenSelectFor(current()) ?? (hiddenBefore?.isConnected ? hiddenBefore : undefined);
    const opt = hidden && bestOption(spoken, Array.from(hidden.options).filter((o) => o.value !== ""), (o) => [o.textContent ?? "", o.value]);
    if (!hidden || !opt) throw new StepError(`I couldn't open ${c.label}.`, "bad_value");
    setNativeValue(hidden, opt.value);
    fire(hidden, "input");
    fire(hidden, "change");
    return `chose ${clean(opt.textContent)} in ${c.label}`;
  }
  const options = Array.from(list.querySelectorAll<HTMLElement>("[role=option]")).filter((o) => o.getAttribute("aria-disabled") !== "true" && !o.hasAttribute("data-disabled"));
  const opt = bestOption(spoken, options, (o) => [o.textContent ?? "", o.getAttribute("aria-label") ?? "", o.getAttribute("data-value") ?? ""]);
  if (!opt) {
    el.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", code: "Escape", bubbles: true }));
    const names = options.map((o) => clean(o.textContent)).filter(Boolean).slice(0, 6);
    throw new StepError(`${c.label} has no "${spoken}" option${names.length ? `. It has ${names.join(", ")}` : ""}.`, "bad_value");
  }
  opt.scrollIntoView?.({ block: "nearest" });
  opt.focus?.();
  opt.click();
  return `chose ${clean(opt.textContent)} in ${c.label}`;
}

function clean(s: string | null | undefined): string {
  return (s ?? "").replace(/\s+/g, " ").trim();
}

function setChecked(c: Control, on: boolean): string {
  if (c.role !== "checkbox" && c.role !== "switch" && c.role !== "radio") throw new StepError(`${c.label} isn't a tick box.`, "bad_action");
  const el = c.el as HTMLElement;
  const isOn = el instanceof HTMLInputElement ? el.checked : el.getAttribute("aria-checked") === "true";
  reveal(el);
  if (isOn !== on) el.click();
  return `${on ? "ticked" : "unticked"} ${c.label}`;
}

/** A combobox you type into (an autocomplete input), not a button that opens a list. */
function isTextInput(el: Element): boolean {
  return el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || (el as HTMLElement).isContentEditable === true;
}

export async function perform(step: Step, c: Control | undefined, live: () => boolean = () => true): Promise<string> {
  if (step.action === "scroll" && !c) {
    const win = typeof window !== "undefined" ? window : undefined;
    const dir = step.value ?? "down";
    const h = win?.innerHeight ?? 600;
    if (/top/.test(dir)) win?.scrollTo?.({ top: 0, behavior: "smooth" });
    else if (/bottom/.test(dir)) win?.scrollTo?.({ top: win.document.body.scrollHeight, behavior: "smooth" });
    else win?.scrollBy?.({ top: dir === "up" ? -h * 0.8 : h * 0.8, behavior: "smooth" });
    return `scrolled ${dir}`;
  }
  if (!c) throw new StepError(`I couldn't find ${step.target ?? "that"} on this page.`, "not_found");
  if (c.disabled && step.action !== "scroll") throw new StepError(`${c.label} is turned off right now.`, "disabled");

  const action = step.action === "navigate" ? (c.role === "heading" || c.role === "region" ? "scroll" : "click") : step.action;
  switch (action) {
    case "scroll":
      reveal(c.el, "start");
      return `went to ${c.label}`;
    case "click": {
      reveal(c.el);
      focus(c.el);
      (c.el as HTMLElement).click();
      return c.role === "link" || c.role === "tab" ? `opened ${c.label}` : `clicked ${c.label}`;
    }
    case "type":
      if (c.role === "combobox" && c.el instanceof HTMLSelectElement) return chooseOption(c, step.value ?? "");
      if (c.role === "combobox" && !isTextInput(c.el)) return chooseCustom(c, step.value ?? "", live);
      return typeInto(c, step.value ?? "");
    case "set":
      if (c.role === "slider") return setSlider(c, step.value ?? "", live);
      if (c.role === "combobox" && c.el instanceof HTMLSelectElement) return chooseOption(c, step.value ?? "");
      if (c.role === "combobox" && !isTextInput(c.el)) return chooseCustom(c, step.value ?? "", live);
      if (c.role === "radio") return setChecked(c, true);
      if (c.role === "checkbox" || c.role === "switch") return setChecked(c, !/^(off|no|false|unchecked|disabled)$/i.test(step.value ?? ""));
      return typeInto(c, step.value ?? "");
    case "check":
      return setChecked(c, true);
    case "uncheck":
      return setChecked(c, false);
    default:
      throw new StepError(`I can't do "${step.action}" here.`, "bad_action");
  }
}

/** Wait until the page stops changing (or a cap), so the next step sees the new page. */
export function settle(doc: Document, quietMs = 120, maxMs = 3000): Promise<void> {
  return new Promise((resolve) => {
    const win = doc.defaultView;
    if (!win || typeof win.MutationObserver === "undefined") {
      setTimeout(resolve, quietMs);
      return;
    }
    let timer = setTimeout(done, quietMs);
    const cap = setTimeout(done, maxMs);
    const obs = new win.MutationObserver(() => {
      clearTimeout(timer);
      timer = setTimeout(done, quietMs);
    });
    obs.observe(doc.body ?? doc.documentElement, { subtree: true, childList: true, attributes: true, characterData: true });
    function done() {
      clearTimeout(timer);
      clearTimeout(cap);
      obs.disconnect();
      resolve();
    }
  });
}
