import { clean, normalise, similarity } from "./text";
import type { Command, Control, Plan, Snapshot, Step } from "./types";

/**
 * The local planner: turns one spoken sentence into steps with no model call. It splits the
 * sentence into clauses ("..., and then ...", "..., click ..."), reads the verb of each, and
 * names a target. Targets are resolved against the page just before each step runs.
 */

const VERB_WORDS = "go|open|show|take|navigate|switch|jump|head|bring|view|click|press|tap|hit|select|choose|pick|set|change|turn|put|move|make|slide|drag|type|enter|write|fill|steer|search|scroll|check|tick|untick|uncheck|enable|disable|find|name|call|generate";

const LEAD_FILLER = /^(?:(?:hey|hi|ok(?:ay)?|right|so|um+|uh+|now|please|and|then|also|alright|next|after that|could you|can you|would you|will you|i want to|i want you to|i'd like to|i would like to|let's|lets|let us|go ahead and|just|maybe|first|finally|lastly)\b[\s,]*)+/i;
const TRAIL_FILLER = /[\s,]*(?:\b(?:please|for me|thanks|thank you|now)\b[\s,]*)*[.?!]*$/i;

/** Split "a, and then b, then c, click d" into clauses without breaking "sporty, funky, and black and red". */
export function splitClauses(utterance: string): string[] {
  const text = utterance.replace(/\s+/g, " ").trim();
  const parts = text
    // "and then", ", then", "then" between clauses
    .split(/(?:[,;]\s*)?\band then\b|(?:[,;]\s*)\bthen\b|[.;!?](?:\s+|$)|\bafter that\b/i)
    .flatMap((p) => p.split(new RegExp(`(?:,\\s*(?:and\\s+)?|\\s+and\\s+)(?=(?:(?:let'?s|please|also|now)\\s+)?(?:${VERB_WORDS})\\b)`, "i")));
  return parts.map(tidyClause).filter(Boolean);
}

function tidyClause(clause: string): string {
  return clean(clause).replace(LEAD_FILLER, "").replace(TRAIL_FILLER, "").trim();
}

/** The text to type, tidied: "sporty, funky, and black and red" -> "sporty, funky, black and red". */
export function tidyTyped(text: string): string {
  return clean(text)
    .replace(/^["'\u201c\u2018]|["'\u201d\u2019]$/g, "")
    .replace(/,\s*and\s+/gi, ", ")
    .replace(/[.!?]+$/, "")
    .trim();
}

const NAV = /^(?:open(?: up)?|go(?: back)? (?:to|into)|goto|show(?: me)?|take me to|navigate to|switch to|jump to|head to|bring up|view|visit)\s+(?:the\s+|my\s+)?(.+)$/i;
const CLICK = /^(?:click(?: on)?|press|tap(?: on)?|hit|select|choose|pick|activate|push)\s+(?:the\s+|on\s+)?(.+?)(?:\s+button)?$/i;
const SCROLL_DIR = /^scroll\s+(up|down|to the top|to the bottom|to top|to bottom)$/i;
const SCROLL_TO = /^(?:scroll(?: down| up)? to|find|focus(?: on)?)\s+(?:the\s+)?(.+)$/i;
const SET = /^(?:set|change|turn|put|move|make|slide|drag|switch)\s+(?:the\s+|my\s+)?(.+?)\s+(?:all the way\s+)?(?:to|at|up to|down to|as|on)\s+(?:the\s+)?(.+)$/i;
const TYPE_INTO = /^(?:type|enter|write|input|put|fill in|add)\s+(.+?)\s+(?:in|into|in to|as the|for the|under)\s+(?:the\s+)?(.+)$/i;
const FILL_WITH = /^(?:fill(?: in)?|set)\s+(?:the\s+)?(.+?)\s+with\s+(.+)$/i;
const SEARCH = /^search(?: for)?\s+(.+)$/i;
const CHECK = /^(check|tick|enable|turn on|switch on|untick|uncheck|disable|turn off|switch off)\s+(?:the\s+)?(.+)$/i;
const GENERIC_VERB = /^(generate|create|save|submit|send|delete|remove|add|upload|publish|share|download|export|refresh|reset|start|stop|cancel|close|next|back|continue|done|finish)\b(.*)$/i;

/** Compile "create (a) quote (for {client})" into a regex with named slots. */
function compilePhrase(phrase: string): RegExp {
  // Tokenise by hand: words, (optional groups) and {slots}.
  const re = /\(|\)|\{(\w+)\}|[^\s(){}]+/g;
  let src = "";
  let m: RegExpExecArray | null;
  while ((m = re.exec(phrase))) {
    if (m[0] === "(") src += "(?:";
    else if (m[0] === ")") src += ")?";
    else if (m[1]) src += `(?<${m[1]}>.+?) ?`;
    else {
      const w = normalise(m[0]);
      if (w) src += `${w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")} ?`;
    }
  }
  return new RegExp(`^${src.replace(/ \?$/, "")} ?$`);
}

/** Find the slot words in what was actually said, to keep its capitals: "Salt Line Surf". */
function originalCase(utterance: string, slot: string): string {
  const words = slot.split(" ").map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  const m = new RegExp(words.join("[^a-z0-9%]+"), "i").exec(utterance.normalize("NFKD").replace(/[\u0300-\u036f]/g, ""));
  return m ? m[0] : slot;
}

export function matchCommand(utterance: string, commands: Command[]): { command: Command; slots: Record<string, string> } | undefined {
  const said = normalise(tidyClause(utterance));
  for (const command of commands) {
    for (const phrase of command.phrases) {
      const m = compilePhrase(phrase).exec(said);
      if (m) {
        const slots: Record<string, string> = {};
        for (const [k, v] of Object.entries(m.groups ?? {})) if (v) slots[k] = originalCase(utterance, v.trim());
        return { command, slots };
      }
    }
  }
  return undefined;
}

const CLICKABLE = new Set(["link", "button", "tab", "menuitem", "option", "checkbox", "radio", "switch", "combobox"]);
const SETTABLE = new Set(["slider", "combobox", "textbox", "checkbox", "switch", "radio"]);

export interface ResolveContext {
  /** The section of the control the previous step used: ties go to the same section. */
  lastSection?: string;
}

export interface Resolved {
  control: Control;
  score: number;
}

function testIdWords(id: string | undefined): string {
  return id ? id.replace(/[-_]+/g, " ") : "";
}

function scoreControl(query: string, c: Control, ctx: ResolveContext): number {
  let s = Math.max(similarity(query, c.label), similarity(query, c.name) * 0.95, c.hint ? similarity(query, c.hint) : 0, c.testId ? similarity(query, testIdWords(c.testId)) * 0.85 : 0);
  if (s === 0) return 0;
  if (c.inView) s += 0.02;
  if (ctx.lastSection && c.section === ctx.lastSection) s += 0.12;
  if (c.disabled) s -= 0.3;
  return s;
}

/** Find the control a step means. */
export function resolve(step: Step, snap: Snapshot, ctx: ResolveContext = {}): Resolved | undefined {
  if (step.ref) {
    // Bound to an element by a model plan: use it if it is still on the page, never a lookalike.
    const byRef = snap.controls.find((c) => c.el === step.ref);
    if (byRef) return { control: byRef, score: 1 };
    // A model chose this exact element. If it's gone or hidden, don't guess a lookalike.
    return undefined;
  }
  if (step.id != null && !step.target) {
    const byId = snap.controls.find((c) => c.id === step.id);
    if (byId) return { control: byId, score: 1 };
  }
  const query = step.target;
  if (!query) return undefined;
  let pool: Control[];
  switch (step.action) {
    case "click":
      pool = snap.controls.filter((c) => CLICKABLE.has(c.role));
      break;
    case "scroll":
      pool = snap.controls.filter((c) => c.role === "heading" || c.role === "region");
      if (!pool.length) pool = snap.controls;
      break;
    case "set":
      pool = snap.controls.filter((c) => SETTABLE.has(c.role));
      break;
    case "type":
      pool = snap.controls.filter((c) => c.role === "textbox" || c.role === "combobox");
      break;
    case "check":
    case "uncheck":
      pool = snap.controls.filter((c) => c.role === "checkbox" || c.role === "switch" || c.role === "radio");
      break;
    case "navigate":
      pool = snap.controls.filter((c) => CLICKABLE.has(c.role) || c.role === "heading" || c.role === "region");
      break;
    default:
      pool = snap.controls;
  }
  let best: Resolved | undefined;
  for (const c of pool) {
    let s = scoreControl(query, c, ctx);
    // "Go to brand concepts": an exact heading beats a partial link; "open brand": a link beats a heading.
    if (step.action === "navigate") {
      if (c.role === "heading" || c.role === "region") s -= 0.04;
      else if (c.role === "link" || c.role === "tab") s += 0.01;
    }
    if (s > (best?.score ?? 0)) best = { control: c, score: s };
  }
  return best && best.score >= 0.45 ? best : undefined;
}

function sliderLike(c: Control | undefined): boolean {
  return c?.role === "slider";
}

/** Turn one clause into a step, using the page to settle "set X to Y" versus "steer it Y". */
export function parseClause(clause: string, snap: Snapshot): Step | undefined {
  let m: RegExpExecArray | null;
  if ((m = SCROLL_DIR.exec(clause))) return { action: "scroll", value: m[1]!.toLowerCase() };
  if ((m = TYPE_INTO.exec(clause))) return { action: "type", target: m[2]!, value: tidyTyped(m[1]!) };
  if ((m = FILL_WITH.exec(clause))) return { action: "type", target: m[1]!, value: tidyTyped(m[2]!) };
  if ((m = CHECK.exec(clause))) {
    const off = /^(untick|uncheck|disable|turn off|switch off)$/i.test(m[1]!);
    return { action: off ? "uncheck" : "check", target: m[2]! };
  }
  if ((m = SET.exec(clause))) {
    const target = m[1]!;
    const r = resolve({ action: "set", target }, snap);
    if (!r || r.control.role !== "textbox" || sliderLike(r.control)) return { action: "set", target, value: m[2]!.trim() };
    return { action: "type", target, value: tidyTyped(m[2]!) };
  }
  if ((m = SCROLL_TO.exec(clause))) return { action: "scroll", target: m[1]! };
  if ((m = NAV.exec(clause))) return { action: "navigate", target: m[1]! };
  if ((m = CLICK.exec(clause))) return { action: "click", target: m[1]! };
  if ((m = SEARCH.exec(clause))) return { action: "type", target: "search", value: tidyTyped(m[1]!) };

  // "<field verb> it <text>": "steer it sporty", "name it Harbour Kite", "call it ...".
  const words = clause.split(" ");
  const first = normalise(words[0] ?? "");
  for (const c of snap.controls) {
    if (c.role !== "textbox" || c.sensitive) continue;
    const firstNameWord = normalise(c.label).split(" ")[0] ?? "";
    if (first && (firstNameWord === first || (first.length >= 4 && firstNameWord.startsWith(first.slice(0, -1))) || (first === "call" && firstNameWord === "name"))) {
      const rest = words.slice(1).join(" ").replace(/^(?:it|this|them|to|as|with|for|towards?|is)\s+/i, "");
      if (rest) return { action: "type", target: c.label, value: tidyTyped(rest) };
    }
  }

  // A bare action word that is also a button: "generate", "save", "delete this".
  if ((m = GENERIC_VERB.exec(clause))) return { action: "click", target: clause };
  return undefined;
}

export interface LocalPlanInput {
  utterance: string;
  snapshot: Snapshot;
  commands?: Command[];
  maxSteps?: number;
}

/** True when a step might change the page, so later targets can only be checked when they run. */
function mayChangePage(step: Step, snap: Snapshot, ctx: ResolveContext): boolean {
  if (step.action !== "click" && step.action !== "navigate" && step.action !== "command") return false;
  const r = resolve(step, snap, ctx);
  return !r || r.control.role === "link" || r.control.role === "tab" || r.control.role === "button" || r.control.role === "menuitem";
}

export function planLocal({ utterance, snapshot: snap, commands = [], maxSteps = 8 }: LocalPlanInput): Plan {
  const whole = matchCommand(utterance, commands);
  if (whole) return { steps: [{ action: "command", name: whole.command.id, args: whole.slots }], confidence: 1, source: "command" };

  const clauses = splitClauses(utterance);
  const steps: Step[] = [];
  const unresolved: string[] = [];
  let pageMayChange = false;
  const ctx: ResolveContext = {};
  for (const clause of clauses) {
    const cmd = matchCommand(clause, commands);
    if (cmd) {
      steps.push({ action: "command", name: cmd.command.id, args: cmd.slots });
      pageMayChange = true;
      continue;
    }
    // Stop at the first clause it can't place: later steps may depend on it ("set recipient to Al, then send").
    const step = parseClause(clause, snap);
    if (!step) {
      unresolved.push(clause);
      break;
    }
    if (step.target && !pageMayChange) {
      const r = resolve(step, snap, ctx);
      if (!r) {
        unresolved.push(clause);
        break;
      }
      ctx.lastSection = r.control.role === "heading" ? r.control.name : r.control.section;
    }
    if (mayChangePage(step, snap, ctx)) pageMayChange = true;
    steps.push(step);
  }
  const total = clauses.length || 1;
  const confidence = steps.length === 0 ? 0 : (steps.length / total) * (unresolved.length ? 0.6 : 1);
  return { steps: steps.slice(0, maxSteps), confidence, source: "local", unresolved: unresolved.length ? unresolved : undefined };
}

export interface ModelPlanRequest {
  utterance: string;
  page: { title: string; path: string };
  controls: string;
  commands: { id: string; label?: string; phrases: string[] }[];
  /** Which of the server's tools the planner may use. Default "none": only what's on the page. */
  tools?: ToolUse;
  /** Steps already done for this request, when planning again after the page changed. */
  done?: string[];
}

export type ToolUse = "none" | "read" | "all";

export interface ModelPlanResponse {
  steps: { action: Step["action"]; id?: number; value?: string; name?: string; args?: Record<string, unknown>; label?: string; question?: string; meta?: unknown; readOnly?: boolean }[];
  say?: string;
  /** True when more steps are needed once the page has changed, e.g. after a dialog opens. */
  more?: boolean;
}

/** Ask the server's model for a plan. Only the trimmed control list leaves the page. */
/** Return a changed request, a message to refuse with, or false to refuse with a default message. */
export type BeforePlan = (request: ModelPlanRequest, page: Snapshot) => ModelPlanRequest | string | false | void | Promise<ModelPlanRequest | string | false | void>;

/** The server refused or failed to plan. message is the server's own error, safe to show. */
export class PlanError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = "PlanError";
  }
}

export async function planWithModel(
  endpoint: string,
  utterance: string,
  snap: Snapshot,
  commands: Command[],
  fetchImpl: typeof fetch = fetch,
  signal?: AbortSignal,
  beforePlan?: BeforePlan,
  extra: { tools?: ToolUse; done?: string[] } = {},
): Promise<Plan & { say?: string; more?: boolean }> {
  let body: ModelPlanRequest = {
    utterance,
    page: { title: snap.title, path: (() => { try { return new URL(snap.url).pathname; } catch { return ""; } })() },
    controls: snap.text,
    commands: commands.map((c) => ({ id: c.id, label: c.label, phrases: c.phrases })),
    tools: extra.tools ?? "none",
    ...(extra.done?.length ? { done: extra.done } : {}),
  };
  if (beforePlan) {
    let changed: Awaited<ReturnType<BeforePlan>>;
    try {
      changed = await beforePlan(body, snap); // snap: every control whole, with its element
    } catch {
      return { steps: [], confidence: 0, source: "model", say: "That can't be sent." }; // a thrown message could hold the content
    }
    if (changed === false) return { steps: [], confidence: 0, source: "model", say: "I can't send that to be worked out." };
    if (typeof changed === "string") return { steps: [], confidence: 0, source: "model", say: changed };
    if (changed) body = changed;
  }
  const res = await fetchImpl(`${endpoint.replace(/\/$/, "")}/plan`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body), signal });
  if (!res.ok) {
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    throw new PlanError(data.error ?? `Couldn't work that out (${res.status}).`, res.status);
  }
  const data = (await res.json()) as ModelPlanResponse;
  const steps: Step[] = [];
  for (const s of data.steps ?? []) {
    const control = s.id != null ? snap.controls.find((c) => c.id === s.id) : undefined;
    if (s.id != null && !control) continue; // the model named something that isn't there
    steps.push({ action: s.action, id: s.id, ref: control?.el, target: control?.label, value: s.value, name: s.name, args: s.args, label: s.label, question: s.question, meta: s.meta, readOnly: s.readOnly });
  }
  return { steps, confidence: steps.length ? 0.9 : 0, source: "model", say: data.say, more: data.more === true };
}
