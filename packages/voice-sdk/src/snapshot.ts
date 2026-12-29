import { clean } from "./text";
import type { Control, ControlRole, Snapshot } from "./types";

/**
 * Reads the page the way assistive tech does: roles, accessible names, values and ranges of
 * everything a person could use or scroll to. No annotations needed. Optional hints:
 *   data-voice="off"         hide this element and everything inside it
 *   data-voice-hint="..."    extra words to match on
 *   data-voice-risk="high"   always confirm; "safe" is ignored on risk-word controls
 *   data-voice-ticks="A|B|C" labels along a slider, min to max
 */

export interface SnapshotOptions {
  root?: ParentNode;
  allow?: string[];
  deny?: string[];
  /** When a modal dialog or sheet is open, read only the topmost one. Default true. */
  modalScope?: boolean;
}

const DIALOGS = "dialog[open],[role=dialog],[role=alertdialog]";

function isModal(el: Element): boolean {
  if (el.closest("voice-overlay,[data-voice-ui]")) return false;
  if (el.getAttribute("aria-modal") === "true") return true;
  try {
    if (el.matches(":modal")) return true;
  } catch {
    /* :modal isn't supported here */
  }
  // Radix and similar libraries hide everything else with aria-hidden instead of setting aria-modal.
  const body = el.ownerDocument.body;
  return !!body && Array.from(body.children).some((c) => c.getAttribute("aria-hidden") === "true" && !c.contains(el));
}

function optionNames(opts: Element[]): string[] | undefined {
  const names = opts.map((o) => clean(o.textContent)).filter(Boolean);
  return names.length ? names.slice(0, 30) : undefined;
}

/** The listbox a combobox controls, when it is in the page. */
export function listFor(el: Element): Element | undefined {
  const doc = el.ownerDocument;
  for (const attr of ["aria-controls", "aria-owns"]) {
    for (const id of (el.getAttribute(attr) ?? "").split(/\s+/).filter(Boolean)) {
      const list = doc.getElementById(id);
      if (list && (list.getAttribute("role") === "listbox" || list.querySelector("[role=option]"))) return list;
    }
  }
  return undefined;
}

/** A hidden native select that mirrors a custom dropdown (Radix renders one next to the trigger). */
export function hiddenSelectFor(el: Element): HTMLSelectElement | undefined {
  for (let p = el.parentElement, i = 0; p && i < 2; p = p.parentElement, i++) {
    const sel = Array.from(p.querySelectorAll("select")).find((s) => s.closest("[aria-hidden='true']") || s.getAttribute("aria-hidden") === "true" || s.tabIndex < 0);
    if (sel) return sel as HTMLSelectElement;
  }
  return undefined;
}

/** The topmost open modal dialog or sheet, if there is one. */
export function topModal(root: ParentNode, layout: boolean): Element | undefined {
  const open = Array.from(root.querySelectorAll(DIALOGS)).filter((d) => isModal(d) && !isHidden(d, layout));
  return open[open.length - 1]; // portals append, so the last one opened sits on top
}

const ROLE_ALIASES: Record<string, ControlRole> = {
  link: "link",
  button: "button",
  textbox: "textbox",
  searchbox: "textbox",
  spinbutton: "textbox",
  slider: "slider",
  checkbox: "checkbox",
  radio: "radio",
  switch: "switch",
  combobox: "combobox",
  listbox: "combobox",
  tab: "tab",
  menuitem: "menuitem",
  menuitemcheckbox: "menuitem",
  menuitemradio: "menuitem",
  option: "option",
  treeitem: "link",
  heading: "heading",
  region: "region",
};

const TEXT_INPUTS = new Set(["", "text", "search", "email", "url", "tel", "number", "password", "date", "time", "datetime-local", "month", "week"]);
const CANDIDATES = [
  "a[href]",
  "button",
  "input",
  "select",
  "textarea",
  "summary",
  "[contenteditable='']",
  "[contenteditable='true']",
  "[role]",
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "section[aria-label]",
  "section[aria-labelledby]",
].join(",");
const LANDMARKS = "nav,main,aside,header,footer,form[aria-label],[role=navigation],[role=main],[role=complementary],[role=banner],[role=contentinfo],[role=search],[role=dialog],[role=alertdialog],dialog";
const SENSITIVE_AUTOCOMPLETE = /\b(cc-number|cc-csc|cc-exp|cc-exp-month|cc-exp-year|one-time-code|current-password|new-password)\b/i;
const SENSITIVE_NAME = /password|passwd|passcode|passphrase|\bpin\b|\bcvv2?\b|\bcvc\b|\bcsc\b|card ?(?:number|no|num)|\bcc ?(?:num|number|no)\b|credit card|debit card|security code|verification code|auth(?:entication)? code|one ?time|\botp\b|\b2fa\b|\bmfa\b|\btotp\b|recovery code|backup code|api key|access token|secret key|tax file|\btfn\b|\bssn\b|social security|bank account|account number|\bbsb\b|\biban\b|routing number|transfer code|auth code|\bepp\b/i;

export function roleOf(el: Element): ControlRole | undefined {
  const explicit = el.getAttribute("role")?.trim().split(/\s+/)[0];
  if (explicit) {
    if (explicit === "presentation" || explicit === "none") return undefined;
    const mapped = ROLE_ALIASES[explicit];
    if (mapped) return mapped;
  }
  const tag = el.tagName.toLowerCase();
  if (tag === "a") return el.hasAttribute("href") ? "link" : undefined;
  if (tag === "button" || tag === "summary") return "button";
  if (tag === "select") return "combobox";
  if (tag === "textarea") return "textbox";
  if (/^h[1-6]$/.test(tag)) return "heading";
  if (tag === "section") return "region";
  if (tag === "input") {
    const type = (el.getAttribute("type") ?? "").toLowerCase();
    if (type === "hidden") return undefined;
    if (type === "range") return "slider";
    if (type === "checkbox") return "checkbox";
    if (type === "radio") return "radio";
    if (type === "button" || type === "submit" || type === "reset" || type === "image") return "button";
    if (TEXT_INPUTS.has(type)) return "textbox";
    return undefined;
  }
  if ((el as HTMLElement).isContentEditable || el.getAttribute("contenteditable") === "true" || el.getAttribute("contenteditable") === "") return "textbox";
  return undefined;
}

function isAriaHidden(node: Element): boolean {
  return node.getAttribute("aria-hidden") === "true";
}

/** Visible text of an element, skipping aria-hidden and hidden parts, plus image alt text. */
export function visibleText(el: Element): string {
  const parts: string[] = [];
  const walk = (node: Node) => {
    if (node.nodeType === 3) {
      parts.push(node.textContent ?? "");
      return;
    }
    if (node.nodeType !== 1) return;
    const e = node as Element;
    if (isAriaHidden(e) || e.hasAttribute("hidden")) return;
    const tag = e.tagName.toLowerCase();
    if (tag === "script" || tag === "style" || tag === "template") return;
    if (tag === "img") parts.push(` ${e.getAttribute("alt") ?? ""} `);
    if (tag === "svg" && e.getAttribute("aria-label")) parts.push(` ${e.getAttribute("aria-label")} `);
    const style = (e as HTMLElement).style;
    if (style && (style.display === "none" || style.visibility === "hidden")) return;
    // Block-level children read as separate words.
    if (/^(div|p|span|small|strong|em|b|i|li|label|br)$/.test(tag)) parts.push(" ");
    e.childNodes.forEach(walk);
    if (tag !== "span" && tag !== "strong" && tag !== "em" && tag !== "b" && tag !== "i") parts.push(" ");
  };
  el.childNodes.forEach(walk);
  return clean(parts.join(""));
}

/** The first visible text run, e.g. "Brand" from a sidebar link reading "Brand / Nothing uploaded yet". */
function firstLine(el: Element): string {
  let found = "";
  const walk = (node: Node): boolean => {
    if (node.nodeType === 3) {
      const t = clean(node.textContent);
      if (t) {
        found = t;
        return true;
      }
      return false;
    }
    if (node.nodeType !== 1) return false;
    const e = node as Element;
    if (isAriaHidden(e) || e.hasAttribute("hidden")) return false;
    for (const child of Array.from(e.childNodes)) if (walk(child)) return true;
    return false;
  };
  walk(el);
  return found;
}

function byIds(doc: Document, ids: string): string {
  return clean(
    ids
      .split(/\s+/)
      .map((id) => doc.getElementById(id))
      .filter((e): e is HTMLElement => !!e)
      .map((e) => e.getAttribute("aria-label") || e.textContent || "")
      .join(" "),
  );
}

/** A practical subset of the W3C accessible name computation. */
export function accessibleName(el: Element): string {
  const doc = el.ownerDocument;
  const labelledBy = el.getAttribute("aria-labelledby");
  if (labelledBy) {
    const n = byIds(doc, labelledBy);
    if (n) return n;
  }
  const aria = clean(el.getAttribute("aria-label"));
  if (aria) return aria;
  const tag = el.tagName.toLowerCase();
  if (tag === "input" || tag === "select" || tag === "textarea") {
    const input = el as HTMLInputElement;
    const labels = input.labels ? Array.from(input.labels) : [];
    const fromLabels = clean(labels.map((l) => visibleText(l)).join(" "));
    if (fromLabels) return fromLabels;
    const type = (input.getAttribute("type") ?? "").toLowerCase();
    if ((type === "submit" || type === "button" || type === "reset") && input.value) return clean(input.value);
    const t = clean(el.getAttribute("title")) || clean(el.getAttribute("placeholder"));
    if (t) return t;
    return "";
  }
  const role = el.getAttribute("role");
  if (role === "slider" || role === "textbox" || role === "combobox" || role === "searchbox") {
    // Radix-style sliders label the root, not the thumb.
    const host = el.parentElement?.closest("[aria-labelledby],[aria-label]");
    if (host && host.contains(el) && !roleOf(host)) {
      const n = host.getAttribute("aria-labelledby") ? byIds(doc, host.getAttribute("aria-labelledby")!) : clean(host.getAttribute("aria-label"));
      if (n) return n;
    }
  }
  const text = visibleText(el);
  if (text) return text;
  return clean(el.getAttribute("title"));
}

/** "Steer it (optional)" reads better as "Steer it". */
function shortLabel(text: string): string {
  return clean(text.replace(/\((?:optional|required)\)|\*$/gi, "")) || text;
}

function hasLayout(doc: Document): boolean {
  const r = doc.documentElement.getBoundingClientRect?.();
  return !!r && (r.width > 0 || r.height > 0);
}

function isHidden(el: Element, layout: boolean): boolean {
  if (el.closest("[hidden],[inert],[data-voice='off']")) return true;
  // aria-hidden hides controls from assistive tech, so from us too.
  if (el.closest("[aria-hidden='true']")) return true;
  const anyEl = el as HTMLElement & { checkVisibility?: (o?: object) => boolean };
  if (layout && typeof anyEl.checkVisibility === "function") {
    if (!anyEl.checkVisibility({ visibilityProperty: true, opacityProperty: false })) return true;
  } else {
    const win = el.ownerDocument.defaultView;
    for (let e: Element | null = el; e; e = e.parentElement) {
      const s = win?.getComputedStyle(e);
      if (s && (s.display === "none" || s.visibility === "hidden")) return true;
    }
  }
  if (layout) {
    const r = el.getBoundingClientRect();
    if (r.width === 0 && r.height === 0) return true;
    // Screen-reader-only text and controls parked off the page can't be seen, so they aren't there.
    if (r.width <= 1 && r.height <= 1) return true;
    const view = el.ownerDocument.defaultView;
    const sx = view?.scrollX ?? 0;
    const sy = view?.scrollY ?? 0;
    if (r.right + sx <= 0 || r.bottom + sy <= 0) return true;
  }
  return false;
}

function isDisabled(el: Element): boolean {
  if ((el as HTMLButtonElement).disabled) return true;
  if (el.getAttribute("aria-disabled") === "true") return true;
  return !!el.closest("fieldset[disabled]");
}

function isSensitive(el: Element, name: string): boolean {
  const type = (el.getAttribute("type") ?? "").toLowerCase();
  if (type === "password") return true;
  if (SENSITIVE_AUTOCOMPLETE.test(el.getAttribute("autocomplete") ?? "")) return true;
  // Split camelCase and snake_case so "cardNumber" and "otp_code" are caught too.
  const words = (s: string) => s.replace(/([a-z0-9])([A-Z])/g, "$1 $2").replace(/[_\-.[\]]+/g, " ");
  const hay = words(`${name} ${el.getAttribute("name") ?? ""} ${el.id} ${el.getAttribute("placeholder") ?? ""} ${el.getAttribute("autocomplete") ?? ""} ${el.getAttribute("data-testid") ?? ""}`);
  return SENSITIVE_NAME.test(hay);
}

function num(v: string | null | undefined): number | undefined {
  if (v == null || v === "") return undefined;
  const n = Number(v);
  return Number.isFinite(n) ? n : undefined;
}

/** Labels shown along a slider, from min to max, found near it without any annotation. */
function findTicks(el: Element, name: string, stepsCount?: number): string[] | undefined {
  const marked = el.closest("[data-voice-ticks]")?.getAttribute("data-voice-ticks");
  if (marked) return marked.split("|").map((s) => s.trim()).filter(Boolean);
  const nameN = name.toLowerCase();
  let best: { ticks: string[]; score: number } | undefined;
  let ancestor: Element | null = el.parentElement;
  for (let depth = 0; ancestor && depth < 4; depth++, ancestor = ancestor.parentElement) {
    for (const cand of Array.from(ancestor.querySelectorAll("*"))) {
      if (cand.contains(el) || el.contains(cand)) continue;
      const kids = Array.from(cand.children);
      if (kids.length < 2 || kids.length > 11) continue;
      if (kids.some((k) => k.children.length > 0 || roleOf(k))) continue;
      const texts = kids.map((k) => clean(k.textContent));
      if (texts.some((t) => !t || t.length > 24)) continue;
      if (texts.some((t) => t.toLowerCase() === nameN || nameN.includes(t.toLowerCase()))) continue;
      let score = 0;
      if (stepsCount && texts.length === stepsCount) score += 3;
      if (cand.closest("[aria-hidden='true']")) score += 2;
      if (el.compareDocumentPosition(cand) & 4) score += 1; // after the slider
      score -= depth * 0.5;
      if (!best || score > best.score) best = { ticks: texts, score };
    }
    if (best && best.score >= 2) break;
  }
  return best && best.score >= 1 ? best.ticks : undefined;
}

function landmarkOf(el: Element): string | undefined {
  const lm = el.parentElement?.closest(LANDMARKS);
  if (!lm) return undefined;
  const role = lm.getAttribute("role") || ({ nav: "navigation", main: "main", aside: "complementary", header: "banner", footer: "contentinfo", form: "form", dialog: "dialog" } as Record<string, string>)[lm.tagName.toLowerCase()] || "region";
  const label = lm.getAttribute("aria-labelledby") ? byIds(lm.ownerDocument, lm.getAttribute("aria-labelledby")!) : clean(lm.getAttribute("aria-label"));
  return label ? `${role}: ${label}` : role;
}

function matchesAny(el: Element, selectors: string[] | undefined): boolean {
  if (!selectors?.length) return false;
  return selectors.some((s) => {
    try {
      return !!el.closest(s);
    } catch {
      return false;
    }
  });
}

export function snapshot(options: SnapshotOptions = {}): Snapshot {
  const doc = typeof document !== "undefined" ? document : undefined;
  let root: ParentNode | undefined = options.root ?? doc;
  if (!root || !doc) return { controls: [], url: "", title: "", text: "" };
  const ownerDoc = (root as Node).ownerDocument ?? (root as Document);
  const layout = hasLayout(ownerDoc);
  // Only what's in front of the user: an open modal blocks the page behind it.
  const modal = options.modalScope === false ? undefined : topModal(root, layout);
  if (modal) root = modal;
  const view = ownerDoc.defaultView;
  const vh = view?.innerHeight ?? 0;
  const vw = view?.innerWidth ?? 0;

  const controls: Control[] = [];
  let lastHeading: string | undefined;
  const all = Array.from(root.querySelectorAll(CANDIDATES));
  for (const el of all) {
    const role = roleOf(el);
    if (!role) continue;
    if (isHidden(el, layout)) continue;
    if (matchesAny(el, options.deny)) continue;
    if (options.allow?.length && !matchesAny(el, options.allow)) continue;
    // A control nested in another control (an icon button inside a link) belongs to the outer one.
    if (role !== "heading" && role !== "region") {
      const outer = el.parentElement?.closest("a[href],button,[role=button],[role=link],[role=tab],[role=menuitem]");
      if (outer && root.contains(outer) && outer !== el) continue;
    }

    const name = accessibleName(el);
    if (role === "heading") {
      if (name) lastHeading = name;
    }
    if (!name && role !== "textbox" && role !== "slider") continue;
    if (role === "region" && !el.getAttribute("aria-label") && !el.getAttribute("aria-labelledby")) continue;

    const tag = el.tagName.toLowerCase();
    const hint = clean(el.getAttribute("data-voice-hint")) || undefined;
    const testId = el.getAttribute("data-testid") ?? el.getAttribute("data-test-id") ?? undefined;
    const riskAttr = el.closest("[data-voice-risk]")?.getAttribute("data-voice-risk");
    const sensitive = isSensitive(el, name);
    const c: Control = {
      id: controls.length,
      role,
      name,
      label: shortLabel(role === "heading" || role === "region" || el.getAttribute("aria-label") || el.getAttribute("aria-labelledby") || tag === "input" || tag === "textarea" || tag === "select" ? name : firstLine(el) || name),
      section: role === "heading" ? undefined : lastHeading,
      landmark: landmarkOf(el),
      testId,
      hint,
      disabled: isDisabled(el),
      inView: true,
      riskMark: riskAttr === "high" ? "high" : riskAttr === "safe" ? "safe" : undefined,
      sensitive,
      el,
    };

    if (sensitive) {
      // Nothing about a sensitive control's value leaves this function.
    } else if (role === "slider") {
      if (tag === "input") {
        const input = el as HTMLInputElement;
        c.min = num(input.min) ?? 0;
        c.max = num(input.max) ?? 100;
        c.step = num(input.step) ?? 1;
        c.value = input.value;
      } else {
        c.min = num(el.getAttribute("aria-valuemin")) ?? 0;
        c.max = num(el.getAttribute("aria-valuemax")) ?? 100;
        c.step = num(el.getAttribute("data-step")) ?? 1;
        c.value = el.getAttribute("aria-valuenow") ?? undefined;
      }
      c.valueText = clean(el.getAttribute("aria-valuetext")) || undefined;
      const stepsCount = c.step ? Math.round((c.max - c.min) / c.step) + 1 : undefined;
      c.ticks = findTicks(el, name, stepsCount && stepsCount <= 11 ? stepsCount : undefined);
    } else if (role === "textbox" && !sensitive) {
      const v = tag === "input" || tag === "textarea" ? (el as HTMLInputElement).value : el.textContent ?? "";
      c.value = clean(v); // full here; describe() clips what is sent
    } else if (role === "checkbox" || role === "radio" || role === "switch") {
      c.checked = tag === "input" ? (el as HTMLInputElement).checked : el.getAttribute("aria-checked") === "true";
    } else if (role === "combobox" && tag === "select") {
      const sel = el as HTMLSelectElement;
      c.value = clean(sel.selectedOptions[0]?.textContent);
      c.options = optionNames(Array.from(sel.options));
    } else if (role === "combobox") {
      // A custom dropdown (Radix Select and the like): a button showing the choice, a listbox when open,
      // and often a hidden native <select> beside it that lists every choice.
      const list = listFor(el);
      const hidden = hiddenSelectFor(el);
      if (list) c.options = optionNames(Array.from(list.querySelectorAll("[role=option]")));
      else if (hidden) c.options = optionNames(Array.from(hidden.options).filter((o) => o.value !== ""));
      if (tag !== "input") c.value = clean(el.textContent) || undefined;
      else c.value = clean((el as HTMLInputElement).value) || undefined;
    }

    if (layout) {
      const r = el.getBoundingClientRect();
      c.inView = r.bottom > 0 && r.right > 0 && r.top < vh && r.left < vw;
    }
    controls.push(c);
  }

  const dialog = modal ? accessibleName(modal) || "dialog" : undefined;
  const text = describe(controls);
  return {
    controls,
    url: view?.location?.href ?? "",
    title: ownerDoc.title,
    text: dialog ? `Open dialog "${dialog.slice(0, 80)}". Only its controls can be used.\n${text}` : text,
    dialog,
  };
}

/**
 * One line per control. No page prose and no sensitive values, so it is safe to send to a model.
 * Names and values are clipped to 80 characters and sections to 60 here. The Control objects keep
 * them whole, so an app can check the full text (see beforePlan).
 */
export function describe(controls: Control[]): string {
  return controls
    .map((c) => {
      const bits = [`[${c.id}] ${c.role} "${c.name.slice(0, 80)}"`];
      if (c.disabled) bits.push("disabled");
      if (c.role === "slider") {
        bits.push(`value=${c.value ?? "?"}${c.valueText ? ` (${c.valueText})` : ""} range ${c.min}..${c.max}`);
        if (c.ticks) bits.push(`ticks ${c.ticks.join("|")}`);
      } else if (c.sensitive) {
        bits.push("sensitive");
      } else if (c.value) {
        bits.push(`value="${c.value.slice(0, 80)}"`);
      }
      if (c.options) bits.push(`options ${c.options.map((o) => o.slice(0, 40)).join("|")}`);
      if (c.checked !== undefined) bits.push(c.checked ? "checked" : "unchecked");
      if (c.testId) bits.push(`testid=${c.testId}`);
      if (c.landmark) bits.push(`in ${c.landmark}`);
      if (c.section) bits.push(`under "${c.section.slice(0, 60)}"`);
      return bits.join(" ");
    })
    .join("\n");
}
