/** Roles the snapshot understands. They follow WAI-ARIA names. */
export type ControlRole =
  | "link"
  | "button"
  | "textbox"
  | "slider"
  | "checkbox"
  | "radio"
  | "switch"
  | "combobox"
  | "tab"
  | "menuitem"
  | "option"
  | "heading"
  | "region";

/** One thing on screen that can be used or scrolled to. */
export interface Control {
  /** Position in this snapshot. Only valid for this snapshot. */
  id: number;
  role: ControlRole;
  /** Accessible name, whitespace collapsed. */
  name: string;
  /** The first line of the name (e.g. "Brand" from "Brand Nothing uploaded yet"). */
  label: string;
  value?: string;
  checked?: boolean;
  min?: number;
  max?: number;
  step?: number;
  /** Human text for the current value (aria-valuetext), e.g. "Balanced". */
  valueText?: string;
  /** Labels along a slider from min to max, e.g. ["Safe", "Balanced", "Wild"]. */
  ticks?: string[];
  /** A dropdown's choices, when they can be read without opening it. */
  options?: string[];
  /** The heading or landmark this control sits under. */
  section?: string;
  /** The landmark (nav, main...) and its label, e.g. "navigation: Launch sequence". */
  landmark?: string;
  testId?: string;
  /** Developer hint from data-voice-hint. */
  hint?: string;
  disabled: boolean;
  /** True when it is at least partly inside the viewport (always true without layout). */
  inView: boolean;
  /** Developer risk mark from data-voice-risk. */
  riskMark?: "high" | "safe";
  /** Never type into or read this one (password, card number, one-time code). */
  sensitive: boolean;
  el: Element;
}

export interface Snapshot {
  controls: Control[];
  url: string;
  title: string;
  /** Compact text for a model: one line per control, no page text, no sensitive values. */
  text: string;
  /** The open modal dialog or sheet the snapshot was limited to, by name. */
  dialog?: string;
}

export type StepAction = "click" | "type" | "set" | "scroll" | "check" | "uncheck" | "navigate" | "command" | "tool" | "say";

/**
 * One step of a plan. Local plans hold a `target` phrase that is resolved just before the
 * step runs (so steps after a page change find controls on the new page). Model plans hold
 * a snapshot `id` as well.
 */
export interface Step {
  action: StepAction;
  /** Words naming the target, e.g. "creativity". */
  target?: string;
  /** Snapshot id from a model plan. Only valid for the snapshot the plan was made from. */
  id?: number;
  /** The element a model plan chose, so later steps still find it after the page changes. */
  ref?: Element;
  /** Text to type, or the spoken value for a slider ("wild", "max", "70%"). */
  value?: string;
  /** Command or tool name for "command" and "tool" steps. */
  name?: string;
  args?: Record<string, unknown>;
  /** Tool steps: a friendly name, the server's exact confirm question, and meta sent back with the call. */
  label?: string;
  question?: string;
  meta?: unknown;
  /** Tool steps: the server says this tool only reads, so no confirm. */
  readOnly?: boolean;
}

export interface Plan {
  steps: Step[];
  /** What the planner understood, for captions. */
  summary?: string;
  /** 0 to 1. Below the threshold the model planner is tried. */
  confidence: number;
  source: "command" | "local" | "model";
  /** Clauses the local planner couldn't turn into a step. */
  unresolved?: string[];
}

export interface CommandContext {
  /** Values for {slots} in the matched phrase. */
  slots: Record<string, string>;
  utterance: string;
  say: (text: string) => void;
  /** Call one of the server's tools as this user (no confirm: ask with risk "confirm" on the command). */
  callTool: (name: string, args?: Record<string, unknown>) => Promise<{ say?: string; result?: unknown; open?: string }>;
  /** Go to a same-site path, through the app's navigate option if it has one. */
  navigate: (path: string) => void;
}

export type StepOutcome = "done" | "declined" | "failed" | "skipped";

export interface Command {
  id: string;
  /** Phrases like "go to invoice" or "create (a) quote for {client}". Brackets are optional words. */
  phrases: string[];
  /** "confirm" asks before running. Default "safe". */
  risk?: "safe" | "confirm";
  /** Shown and spoken in the read-back and confirm card. */
  label?: string;
  run: (ctx: CommandContext) => unknown | Promise<unknown>;
}

export type VoiceState =
  | "idle"
  | "listening"
  | "hearing"
  | "transcribing"
  | "thinking"
  | "confirming"
  | "acting"
  | "speaking";

/**
 * "auto": your server's speech if it's set up, else local speech in the browser, else the browser's
 * own recogniser. "local": always local (Moonshine in the browser, nothing leaves the machine).
 */
export type SpeechMode = "gateway" | "browser" | "local" | "auto" | "none";

export interface AgentOptions {
  /** Turn the page agent off to allow registered commands only. Default true. */
  enabled?: boolean;
  /** CSS selectors the agent may act inside. Default: the whole document. */
  allow?: string[];
  /** CSS selectors the agent must never touch. */
  deny?: string[];
  /**
   * Accessible names (or data-testid values) that are safe even though they contain a risk
   * word, e.g. ["Send to preview"]. Pay and delete words still always confirm.
   */
  trust?: string[];
  /** Most steps one sentence can make. Default 8. */
  maxSteps?: number;
  /** Milliseconds to wait after a step for the page to settle. Default 120. */
  settleMs?: number;
  /**
   * Only change a dropdown, tick box, switch, radio or slider when the request names it or the
   * value. Default true.
   */
  requireMention?: boolean;
  /** Your app's own risky words, e.g. ["approve payout", "pause all"]. Controls naming them ask first. */
  riskWords?: string[];
}

export interface VoiceEvents {
  state: VoiceState;
  heard: string;
  plan: Plan;
  step: { step: Step; control?: Control; index: number };
  confirm: { step: Step; control?: Control; question: string };
  done: { said: string; steps: Step[]; results: { step: Step; outcome: StepOutcome }[] };
  error: { message: string; code: string };
  fallback: { from: "gateway" | "local"; to: "browser"; reason: string };
  mic: { open: boolean };
  /** One whole request, for debugging. Only fires when `record` is on. */
  turn: VoiceTurn;
}

/** Everything about one request: what was recorded, heard, planned and done. */
export interface VoiceTurn {
  /** The recording as 16 kHz mono WAV (local and server speech; not the browser's own recogniser). */
  audio?: Blob;
  /** The text as the speech model returned it. */
  raw?: string;
  /** The text after word repair, which is what was acted on. */
  heard?: string;
  plan?: Plan;
  results?: { step: Step; outcome: StepOutcome }[];
  said?: string;
  error?: { message: string; code: string };
  /** Page path when the request started. */
  path?: string;
  startedAt: number;
  ms: number;
}

export type Listener<T> = (payload: T) => void;
