import { normalise, soundKey } from "./text";
import type { Control, Step } from "./types";

/**
 * Rules decide when to ask first. A model can never lower the bar: risky words in the target,
 * its form or its dialog always ask, and pay and delete words ask even when trusted.
 */

// Explicit word forms, matched as whole words after normalising, so "postcard" or "Sendai" don't trip it.
const ALWAYS = [
  "delete", "deletes", "deleting", "deleted", "destroy", "destroying", "erase", "erasing", "wipe", "purge",
  "remove permanently", "permanently",
  "pay", "pays", "paying", "payment", "purchase", "purchasing", "buy", "buying", "checkout", "check out",
  "place order", "order now", "subscribe", "upgrade plan", "transfer", "withdraw", "refund", "charge",
];
const RISKY = [
  "remove", "removing", "send", "sending", "email", "emailing", "resend", "submit", "submitting", "publish", "publishing", "post", "posting",
  "share", "sharing", "invite", "inviting", "archive", "archiving", "cancel subscription", "unsubscribe",
  "sign out", "log out", "logout", "deactivate", "disconnect", "revoke", "reset", "overwrite", "replace all",
  "go live", "deploy", "approve", "reject", "accept",
];

function phraseRegex(list: string[]): RegExp {
  return new RegExp(`(?:^| )(?:${list.map((w) => w.replace(/ /g, " ")).join("|")})(?: |$)`);
}
const ALWAYS_RE = phraseRegex(ALWAYS);
const RISKY_RE = phraseRegex(RISKY);

export type Risk = "safe" | "confirm" | "always";

export function riskOfText(text: string): Risk {
  const n = normalise(text);
  if (!n) return "safe";
  if (ALWAYS_RE.test(n)) return "always";
  if (RISKY_RE.test(n)) return "confirm";
  return "safe";
}

function contextText(el: Element): string {
  const bits: string[] = [];
  // The form that owns a submit button, including one linked with form="id" from outside it.
  const form = (el as HTMLButtonElement).form ?? el.closest("form");
  if (form && el.matches("button:not([type=button]):not([type=reset]), input[type=submit], input[type=image]")) {
    const labelId = form.getAttribute("aria-labelledby");
    bits.push(form.getAttribute("aria-label") ?? "", labelId ? (form.ownerDocument.getElementById(labelId)?.textContent ?? "") : "", form.getAttribute("name") ?? "", form.id, form.getAttribute("action") ?? "", el.getAttribute("formaction") ?? "");
  }
  // A "Continue" in a dialog headed "Delete account?" is a delete.
  const dialog = el.closest("dialog,[role=dialog],[role=alertdialog]");
  if (dialog) {
    const labelId = dialog.getAttribute("aria-labelledby");
    const title = labelId ? dialog.ownerDocument.getElementById(labelId)?.textContent : dialog.getAttribute("aria-label");
    const heading = dialog.querySelector("h1,h2,h3,h4,h5,h6,[role=heading]")?.textContent;
    const desc = dialog.getAttribute("aria-describedby");
    bits.push(title ?? "", heading ?? "", desc ? (dialog.ownerDocument.getElementById(desc)?.textContent ?? "") : "");
  }
  return bits.join(" ");
}

const SUBMIT_WORDS = /^(?:add|create|save|confirm|apply|update|submit|send|done|finish|ok|okay)\b/;

const DISMISS = /^(?:cancel|close|dismiss|back|no thanks|not now|never mind|x)$/;

/** A dialog's own Cancel or Close button: it only closes the dialog, so it never needs a yes. */
export function isDialogDismiss(el: Element, name: string): boolean {
  return !!el.closest("dialog,[role=dialog],[role=alertdialog]") && DISMISS.test(normalise(name));
}

/** A submit button, or one whose name starts with a finishing word, inside a dialog or sheet. */
export function isDialogSubmit(el: Element, name: string): boolean {
  if (!el.closest("dialog,[role=dialog],[role=alertdialog]")) return false;
  if (el.matches("button[type=submit],input[type=submit],input[type=image]")) return true;
  // A plain <button> in a form submits by default.
  if (el.matches("button:not([type])") && (el as HTMLButtonElement).form) return true;
  return SUBMIT_WORDS.test(normalise(name));
}

const FILLER = new Set(["the", "and", "then", "this", "that", "for", "with", "can", "you", "please", "set", "make", "change", "put", "its", "it's", "let", "lets", "let's", "okay", "now", "just", "into", "onto", "from", "our", "your", "my", "optional", "select", "choose", "pick", "tick", "untick", "check", "uncheck", "turn", "switch", "field", "box", "button"]);

function words(text: string): string[] {
  return normalise(text).split(" ").filter((w) => w.length >= 3 && !FILLER.has(w));
}

function sameWord(a: string, b: string): boolean {
  if (a === b) return true;
  if (a.length >= 5 && b.length >= 5 && a.slice(0, 5) === b.slice(0, 5)) return true; // registered, registration
  return a.length >= 4 && b.length >= 4 && soundKey(a) === soundKey(b);
}

/**
 * Did the user mention this control, or the value it's being set to? A model plan must not
 * change a field nobody asked about ("registered for GST" changing a Type dropdown).
 */
export function mentioned(utterance: string, control: Control, value?: string): boolean {
  const said = words(utterance);
  if (!said.length) return true;
  const target = [control.name, control.label, value ?? "", control.testId?.replace(/[-_]/g, " ") ?? ""].flatMap(words);
  return target.some((t) => said.some((s) => sameWord(s, t)));
}

/** A step that changes a choice: a dropdown, tick box, switch, radio or slider. */
export function changesChoice(step: Step, control: Control): boolean {
  if (step.action !== "set" && step.action !== "type" && step.action !== "check" && step.action !== "uncheck" && step.action !== "click") return false;
  if (step.action === "click") return control.role === "checkbox" || control.role === "switch" || control.role === "radio";
  return control.role === "combobox" || control.role === "checkbox" || control.role === "switch" || control.role === "radio" || control.role === "slider";
}

export interface SafetyOptions {
  /** Names or data-testids the developer says are safe despite a risk word (not pay or delete words). */
  trust?: string[];
  /** Extra words that mean "ask first" in this app. */
  riskWords?: string[];
}

/** Does this step need the user's yes first? */
export function assess(step: Step, control: Control | undefined, options: SafetyOptions = {}): Risk {
  // Typing, scrolling and moving a slider change nothing until something is pressed.
  if (step.action === "scroll" || step.action === "say") return "safe";
  // Setting a checkbox, switch or radio is a click, so it gets the same check as a click.
  const toggles = control && (control.role === "checkbox" || control.role === "switch" || control.role === "radio");
  if (step.action === "type" || (step.action === "set" && !toggles)) {
    // A line break in typed text can submit a form, so it counts as pressing Enter.
    if (step.action === "type" && /[\r\n]/.test(step.value ?? "")) return "confirm";
    return control?.riskMark === "high" ? "confirm" : "safe";
  }
  if (!control) return step.action === "tool" || step.action === "command" ? "confirm" : "safe";

  if (step.action === "click" && control.riskMark !== "high" && isDialogDismiss(control.el, control.name)) return "safe";
  const text = `${control.name} ${control.testId ?? ""} ${control.hint ?? ""} ${contextText(control.el)}`;
  let risk = riskOfText(text);
  if (risk === "safe" && options.riskWords?.length) {
    const n = ` ${normalise(text)} `;
    if (options.riskWords.some((w) => normalise(w) && n.includes(` ${normalise(w)} `))) risk = "confirm";
  }
  if (risk === "always") return "always";
  if (control.riskMark === "high") return "confirm";
  const trusted = !!options.trust?.some((t) => normalise(t) === normalise(control.name) || (control.testId != null && t === control.testId));
  if (risk === "confirm") return trusted ? "safe" : "confirm";
  // The button that finishes a dialog ("Add", "Save", "Create") makes the change, so it needs a yes.
  if (step.action === "click" && !trusted && isDialogSubmit(control.el, control.name)) return "confirm";
  // Checking a box is usually harmless, but a "I agree" box gates contracts.
  if ((step.action === "check" || step.action === "uncheck") && /\b(agree|terms|consent|authori[sz]e)\b/.test(normalise(control.name))) return "confirm";
  return "safe";
}
