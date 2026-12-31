import { perform, settle, StepError } from "./executor";
import { Overlay } from "./overlay";
import { Chimes } from "./sounds";
import { matchCommand, planLocal, planWithModel, PlanError, resolve, type BeforePlan, type ResolveContext, type ToolUse } from "./planner";
import { assess, changesChoice, isDialogSubmit, mentioned, riskOfText } from "./safety";
import { accessibleName, snapshot, visibleText } from "./snapshot";
import { BrowserEar, BrowserVoice, browserSpeechSupport, FallbackVoice, GatewayEar, GatewayVoice, SpeechFailure, type Ear, type EarHandlers, type Voice } from "./speech";
import { fixMishears, listJoin, normalise } from "./text";
import type { LocalSpeechOptions } from "./local";
import type { AgentOptions, Command, Control, Listener, Plan, VoiceEvents, VoiceState, SpeechMode, Step, StepOutcome } from "./types";

export interface VoiceOptions {
  /**
   * Sensible settings in one word (see the README's "Recommended models"):
   * "private" and "accuracy": your server's speech only, never the browser's. Pair with the same
   * preset in voiceRoutes. "local": speech in the browser and the built-in planner, no server.
   * "hybrid": speech in the browser, planning on your server.
   */
  preset?: "private" | "accuracy" | "local" | "hybrid";
  /** Send the words on screen and in your commands as hints to the speech model. Default true. */
  speechHints?: boolean;
  /**
   * "auto" (default): your Gateway routes, falling back to the browser's speech if they fail.
   * "gateway": your routes only, never the browser's speech. "browser": free, no key. "none": typing only.
   */
  speech?: SpeechMode;
  /** Base URL of the routes from @agentico-ai/voice-sdk/next. Default "/api/voice". */
  endpoint?: string;
  /** BCP 47 language for browser speech. Default the page's lang, else "en-AU". */
  lang?: string;
  commands?: Command[];
  /** Page agent options, or false for registered commands only. */
  agent?: AgentOptions | false;
  /** "auto" (default): local planner first, the model when it isn't sure. */
  planner?: "local" | "model" | "auto";
  /** Show the built-in overlay (mic indicator, captions, confirm card). Default true. */
  ui?: boolean;
  /** Where the overlay sits. Default "bottom-right". Fine-tune with the --voice-offset-x and --voice-offset-y CSS variables. */
  uiPosition?: "bottom-right" | "bottom-left" | "top-right" | "top-left";
  /** Read results aloud. Default true. false turns off all speech, confirm questions included. */
  speakBack?: boolean;
  /**
   * How it tells you it's done. "voice" (default): reads back what it did. "sounds": a ding when
   * it worked and a dull tone when it didn't, with no running commentary. Answers you asked for
   * (from a read-only tool or a command that calls say) and confirm questions are still spoken.
   * "both": the sounds and the read-back.
   */
  feedback?: "voice" | "sounds" | "both";
  /**
   * Fix words the speech model often mishears, before anything is planned, e.g.
   * { adventure: "add venture" }. Whole words, any case. Or a function that returns the fixed text.
   */
  corrections?: Record<string, string> | ((text: string) => string);
  /**
   * Repair words heard as something that sounds the same, using the app's own words: what's on
   * screen, the registered commands and `vocabulary`. "adventure" becomes "add venture" when
   * there's an "Add venture" button. Default true.
   */
  autoCorrect?: boolean;
  /** Extra app words to listen for, e.g. product names or actions that aren't on screen yet. */
  vocabulary?: string[];
  /** Tool names (from your server executor) that only read, so they run without a confirm. */
  readOnlyTools?: string[];
  /** Override fetch, e.g. to add auth headers. */
  fetch?: typeof fetch;
  /** Where to look for controls. Default the whole document. */
  root?: ParentNode;
  /**
   * Check or trim what goes to the server's planner, in the browser. It gets the request and the
   * page snapshot, where every control's name, section, hint and value is whole (the request's
   * controls text clips them), plus its element. Names include text from aria-labelledby and
   * aria-describedby targets outside the control. Return a changed request, a message to refuse
   * with (said to the user), or false for a default refusal.
   */
  beforePlan?: BeforePlan;
  /**
   * Last check before each step runs, after it's been resolved to a control. Return false to skip
   * the rest ("OK, I didn't do that."), or a message to stop with it.
   */
  beforeStep?: (step: Step, control: Control | undefined) => boolean | string | void | Promise<boolean | string | void>;
  /** Opens a page a tool asked for. Default: location.assign. Pass your router's push for client-side navigation. */
  navigate?: (path: string) => void;
  /**
   * Debugging: collect each request (the recording, raw and repaired text, plan, step outcomes,
   * errors and timings) and emit it as a "turn" event. Off by default. Never turn it on in
   * production: recordings and transcripts are personal information.
   */
  record?: boolean;
  /** Show the panel's text box and Go button for typed commands. Default true. */
  typing?: boolean;
  /**
   * Local speech settings (speech "local", or "auto" with no server). false turns local speech off,
   * so "auto" falls back to the browser's recogniser instead.
   */
  local?: LocalSpeechOptions | false;
  /** In quiet mode, also speak why something failed or was refused. Default false. */
  speakErrors?: boolean;
  /** The voice panel's typing hint. Default "Or type: open brand". */
  placeholder?: string;
  /**
   * Let the model use the server's tools. Default false: voice only does what's on screen.
   * "read" allows read-only tools (e.g. "what's due"), true allows all of them (each change is confirmed).
   */
  tools?: boolean | "read";
  /**
   * Check or change the whole reply (and every confirm question) before it is spoken or shown.
   * Return new text, false to stay quiet (the panel shows "That wasn't read out."), or
   * { say, show } to choose what is spoken and what the panel shows.
   */
  beforeSpeak?: (text: string) => string | false | void | { say?: string | false; show?: string };
  /**
   * What the button does. "handsfree" (default): press to turn voice on, and it listens until
   * you turn it off, ending each turn when you go quiet. "push": hold it while you talk.
   * Both keys work in either mode (talkKey and toggleKey).
   */
  mode?: "handsfree" | "push";
  /**
   * Hold to talk, let go to send. Default "V". Plain keys are ignored while typing in a text
   * field, so "v" still types. false for none.
   */
  talkKey?: string | false;
  /** Turn hands-free listening on and off. Default "Alt+V". false for none. */
  toggleKey?: string | false;
  /**
   * How recordings are uploaded in Gateway mode. "wav" (default): converted in the browser to
   * 16 kHz mono WAV, which every speech model takes. "original": the browser's webm or mp4.
   */
  audioUpload?: "wav" | "original";
  /** @deprecated Use talkKey and toggleKey. Sets talkKey in push mode, toggleKey otherwise. */
  hotkey?: string | false;
}

interface Hotkey {
  key: string;
  alt: boolean;
  ctrl: boolean;
  shift: boolean;
  meta: boolean;
  label: string;
}

/** "Alt+V" or "Control+Shift+Space" to a matcher. Letters and digits match by physical key, so Option+V works on a Mac. */
export function parseHotkey(spec: string): Hotkey {
  const parts = spec.split("+").map((p) => p.trim()).filter(Boolean);
  const mods = parts.slice(0, -1).map((m) => m.toLowerCase());
  const key = parts.at(-1) ?? "";
  return {
    key,
    alt: mods.includes("alt") || mods.includes("option"),
    ctrl: mods.includes("control") || mods.includes("ctrl"),
    shift: mods.includes("shift"),
    meta: mods.includes("meta") || mods.includes("cmd") || mods.includes("command"),
    label: parts.join("+"),
  };
}

function keyMatches(h: Hotkey, e: KeyboardEvent): boolean {
  const k = h.key.toLowerCase();
  if (k === "space") return e.code === "Space" || e.key === " ";
  if (/^[a-z]$/.test(k)) return e.code === `Key${k.toUpperCase()}` || e.key.toLowerCase() === k;
  if (/^[0-9]$/.test(k)) return e.code === `Digit${k}` || e.key === k;
  return e.key.toLowerCase() === k || e.code.toLowerCase() === k;
}

/** Typing in a field, where a plain letter key must type rather than trigger voice. */
export function typingIn(e: KeyboardEvent): boolean {
  const el = (e.composedPath?.()[0] ?? e.target) as HTMLElement | null;
  if (!el || typeof el.tagName !== "string") return false;
  if (el.isContentEditable) return true;
  const tag = el.tagName.toLowerCase();
  if (tag === "textarea" || tag === "select") return true;
  if (tag !== "input") return false;
  return !["button", "checkbox", "radio", "range", "submit", "reset", "color", "file", "image"].includes((el as HTMLInputElement).type);
}

const plainKey = (h: Hotkey) => !h.alt && !h.ctrl && !h.meta;

export function hotkeyPressed(h: Hotkey, e: KeyboardEvent): boolean {
  return keyMatches(h, e) && e.altKey === h.alt && e.ctrlKey === h.ctrl && e.shiftKey === h.shift && e.metaKey === h.meta;
}

/** On key up: the main key or one of the required modifiers was let go. */
function hotkeyReleased(h: Hotkey, e: KeyboardEvent): boolean {
  if (keyMatches(h, e)) return true;
  return (h.alt && e.key === "Alt") || (h.ctrl && e.key === "Control") || (h.shift && e.key === "Shift") || (h.meta && e.key === "Meta");
}

export interface PageAction {
  id: string;
  label: string;
  /** Extra phrases; the label itself always matches. */
  phrases?: string[];
  risk?: "safe" | "confirm";
  run: Command["run"];
}

// Matched against normalise()d text, so "that's" reads "that s". A yes must be the whole answer:
// "yes, actually cancel that" is a no.
const YES = /^(?:yes|yeah|yep|yup|sure|ok|okay|confirm|confirmed|do it|go ahead|go for it|please do|correct|that s right|affirmative)(?: (?:please|thanks|thank you|do it|go ahead|confirm|yes))*$/;
const NO = /\b(?:no|nope|nah|cancel|cancell?ed|don t|do not|dont|stop|never mind|nevermind|wait|hold on|abort|not)\b/;
const STOP = /^(?:stop|cancel|quiet|be quiet|shut up|enough|never mind|nevermind|stop talking|pause)$/;
const MIC_OFF = /^(?:stop listening|turn off (?:the )?(?:mic|microphone|voice)|mic off|goodbye|bye|that s all|thats all|close voice)$/;

const DECLINED = "OK, I didn't do that.";
const NOT_READ = "That wasn't read out.";
/** Most times one request is planned: the first plan plus up to two more after the page changes. */
const MAX_ROUNDS = 3;

/** The app's own fixes for words the speech model mishears. */
function applyCorrections(text: string, corrections: VoiceOptions["corrections"]): string {
  if (!corrections || !text) return text;
  if (typeof corrections === "function") return corrections(text) || text;
  let out = text;
  for (const [from, to] of Object.entries(corrections).sort((a, b) => b[0].length - a[0].length)) {
    const esc = from.replace(/[.*+?^${}()|[\]\\]/g, (ch) => `\\${ch}`);
    out = out.replace(new RegExp(`\\b${esc}\\b`, "gi"), to);
  }
  return out;
}

type Handlers = Partial<Record<keyof VoiceEvents, Set<Listener<never>>>>;

export class VoiceController {
  readonly options: Required<Pick<VoiceOptions, "speech" | "endpoint" | "planner" | "ui" | "speakBack">> & VoiceOptions;
  private commands: Command[];
  private handlers: Handlers = {};
  private overlay?: Overlay;
  private ear?: Ear;
  private voice?: Voice;
  private _state: VoiceState = "idle";
  private micOpen = false;
  private runToken = 0;
  private utterance = "";
  private pending?: { resolve: (ok: boolean) => void; control?: Control };
  private startGen = 0;
  private gatewayOk: boolean | undefined;
  private held = false;
  private chimes = new Chimes();
  private answers: string[] = [];
  /** Hands-free listening is on: turns end on silence. Off: push-to-talk, listening only while held. */
  private handsfree: boolean;
  private talkKey?: Hotkey;
  private toggleKey?: Hotkey;
  private keyHandler = (e: KeyboardEvent) => {
    if (this.toggleKey && hotkeyPressed(this.toggleKey, e) && !(plainKey(this.toggleKey) && typingIn(e))) {
      e.preventDefault();
      if (!e.repeat) void this.toggleHandsfree();
      return;
    }
    if (this.talkKey && hotkeyPressed(this.talkKey, e) && !(plainKey(this.talkKey) && typingIn(e))) {
      e.preventDefault();
      if (!e.repeat) void this.pushStart();
      return;
    }
    if (e.key === "Escape" && this._state !== "idle" && this._state !== "listening") {
      if (this.pending) this.cancel();
      else this.interrupt();
    }
  };
  private keyUpHandler = (e: KeyboardEvent) => {
    if (this.held && this.talkKey && hotkeyReleased(this.talkKey, e)) this.pushEnd();
  };
  private blurHandler = () => {
    if (this.held) this.pushEnd(); // the key up would never arrive
  };

  constructor(options: VoiceOptions = {}) {
    const presetDefaults: Partial<VoiceOptions> =
      options.preset === "private" || options.preset === "accuracy" ? { speech: "gateway" }
      : options.preset === "local" ? { speech: "local", planner: "local" }
      : options.preset === "hybrid" ? { speech: "local", planner: "model" }
      : {};
    this.options = { speech: "auto", endpoint: "/api/voice", planner: "auto", ui: true, speakBack: true, ...presetDefaults, ...options };
    this.commands = [...(options.commands ?? [])];
    this.handsfree = options.mode !== "push";
    const legacy = options.hotkey;
    const talk = options.talkKey !== undefined ? options.talkKey : legacy !== undefined && options.mode === "push" ? legacy : "V";
    const toggle = options.toggleKey !== undefined ? options.toggleKey : legacy !== undefined && options.mode !== "push" ? legacy : "Alt+V";
    if (talk) this.talkKey = parseHotkey(talk);
    if (toggle && toggle !== talk) this.toggleKey = parseHotkey(toggle);
    if (typeof window !== "undefined") {
      window.addEventListener("keydown", this.keyHandler);
      window.addEventListener("keyup", this.keyUpHandler);
      window.addEventListener("blur", this.blurHandler);
    }
  }

  /** The button holds to talk (mode "push"). */
  get push(): boolean {
    return this.options.mode === "push";
  }

  /** Hands-free listening is on right now. */
  get handsFree(): boolean {
    return this.micOpen && this.handsfree;
  }

  /** The hold-to-talk key as text, e.g. "V", or undefined when there is none. */
  get hotkeyLabel(): string | undefined {
    return this.talkKey?.label;
  }

  /** The hands-free on/off key as text, e.g. "Alt+V". */
  get toggleKeyLabel(): string | undefined {
    return this.toggleKey?.label;
  }

  /** Turn hands-free listening on (opening the mic) or off (closing it). */
  async toggleHandsfree(): Promise<void> {
    if (this.micOpen && this.handsfree) {
      this.stop();
      return;
    }
    this.handsfree = true;
    if (!this.micOpen) {
      await this.start();
      return;
    }
    this.ear?.setManual?.(false);
    this.overlay?.setMessage("");
    this.earListen();
    this.setState("listening");
  }

  /** Turn voice on or off. */
  async toggle(): Promise<void> {
    if (this.micOpen) this.stop();
    else await this.start();
  }

  /** Push-to-talk: start talking. Opens the mic the first time. Call from a key or pointer down. */
  async pushStart(): Promise<void> {
    if (this.held) return;
    if (this.micOpen && this.handsfree) {
      this.voice?.cancel(); // already listening: holding the key just cuts off a reply
      return;
    }
    this.held = true;
    if (!this.micOpen) {
      this.handsfree = false;
      await this.start(); // listens straight away if the key is still down
      // Let go before the mic was ready: nothing was heard, so say so instead of failing quietly.
      if (!this.held && this.micOpen) this.overlay?.setMessage(`Mic's on. Hold ${this.hotkeyLabel ?? "the button"} while you talk.`);
      return;
    }
    this.voice?.cancel(); // talking over a reply stops it
    this.ear?.listen();
    this.setState("hearing");
  }

  /** Push-to-talk: stop talking and send it. Call from a key or pointer up. */
  pushEnd(): void {
    if (!this.held) return;
    this.held = false;
    if (this.micOpen) this.ear?.finish();
  }

  /** Listen for the next turn. In push mode only while the key is held. */
  private earListen(): void {
    if (!this.handsfree && !this.held) this.ear?.pause();
    else this.ear?.listen();
  }

  /** A reply is playing. Hands-free ears keep listening for barge-in. */
  private earSpeaking(): void {
    if (!this.handsfree && this.held) return;
    this.ear?.speaking();
  }

  private readyMessage(): string {
    if (this.handsfree) return "";
    const toggle = this.toggleKey ? ` Press ${this.toggleKey.label} for hands-free.` : "";
    return (this.talkKey ? `Hold ${this.talkKey.label} to talk.` : "Hold the button to talk.") + toggle;
  }

  // Events -------------------------------------------------------------------

  on<K extends keyof VoiceEvents>(event: K, fn: Listener<VoiceEvents[K]>): () => void {
    const set = (this.handlers[event] ??= new Set()) as unknown as Set<Listener<VoiceEvents[K]>>;
    set.add(fn);
    return () => set.delete(fn);
  }

  private emit<K extends keyof VoiceEvents>(event: K, payload: VoiceEvents[K]): void {
    (this.handlers[event] as unknown as Set<Listener<VoiceEvents[K]>> | undefined)?.forEach((fn) => {
      try {
        fn(payload);
      } catch {
        /* a listener's bug shouldn't stop voice control */
      }
    });
  }

  get state(): VoiceState {
    return this._state;
  }

  get listening(): boolean {
    return this.micOpen;
  }

  private setState(s: VoiceState): void {
    this._state = s;
    this.overlay?.setState(s, this.micOpen, this.micOpen && !this.handsfree);
    this.emit("state", s);
  }

  // Commands -----------------------------------------------------------------

  registerCommand(command: Command): () => void {
    this.commands.push(command);
    return () => {
      this.commands = this.commands.filter((c) => c !== command);
    };
  }

  /** App-supplied page actions, tried before reading the DOM. */
  registerAction(action: PageAction): () => void {
    return this.registerCommand({ id: action.id, label: action.label, phrases: [action.label, ...(action.phrases ?? [])], risk: action.risk, run: action.run });
  }

  setCommands(commands: Command[]): void {
    this.commands = [...commands];
  }

  // UI -----------------------------------------------------------------------

  private ui(): Overlay | undefined {
    if (!this.options.ui || typeof document === "undefined") return undefined;
    return (this.overlay ??= new Overlay({
      onText: (t) => {
        if (this.options.record) this.turnStart().raw = t;
        void this.handleText(t);
      },
      ...(this.options.record ? { onAudio: (wav: Blob) => void (this.turnStart().audio = wav) } : {}),
      onStop: () => (this.pending ? this.cancel() : this.interrupt()),
      onConfirm: () => this.confirm(),
      onCancel: () => this.cancel(),
      onClose: () => this.stop(),
    }, document, this.options.uiPosition, this.options.placeholder, this.options.typing !== false));
  }

  /** Open the panel for typing, without the mic. */
  openPanel(): void {
    const ui = this.ui();
    ui?.show();
    ui?.focusInput();
  }

  // Speech -------------------------------------------------------------------

  private lang(): string {
    return this.options.lang || (typeof document !== "undefined" && document.documentElement.lang) || "en-AU";
  }

  private fetcher(): typeof fetch {
    return this.options.fetch ?? ((...a) => fetch(...a));
  }

  /** Asks the server which Gateway features are set up. Cached for the session. */
  async gatewayStatus(): Promise<boolean> {
    if (this.options.speech === "browser" || this.options.speech === "none") return false;
    if (this.gatewayOk !== undefined) return this.gatewayOk;
    try {
      const res = await this.fetcher()(`${this.options.endpoint}/status`, { method: "GET" });
      const data = (await res.json().catch(() => ({}))) as { speech?: boolean };
      this.gatewayOk = res.ok && data.speech === true;
    } catch {
      this.gatewayOk = false;
    }
    return this.gatewayOk;
  }

  private earHandlers(): EarHandlers {
    return {
      onText: (t) => {
        if (this.options.record) this.turnStart().raw = t;
        void this.handleText(t);
      },
      ...(this.options.record ? { onAudio: (wav: Blob) => void (this.turnStart().audio = wav) } : {}),
      onInterim: (t) => this.overlay?.setHeard(t),
      onSpeechStart: () => {
        if (this._state === "listening" || this._state === "idle") this.setState("hearing");
      },
      onBargeIn: () => {
        this.voice?.cancel();
        this.setState("hearing");
      },
      onLevel: (l) => this.overlay?.setLevel(l),
      onTranscribing: () => this.setState("transcribing"),
      onLoading: (p) => {
        this.overlay?.setMessage("Getting voice ready (first time only)");
        this.overlay?.setProgress(p ?? null);
      },
      onReady: () => {
        this.overlay?.setProgress(undefined);
        if (this.micOpen && !this.held && this._state === "listening") this.overlay?.setMessage(this.readyMessage());
      },
      onError: (e) => void this.earError(e),
    };
  }

  private async earError(e: SpeechFailure): Promise<void> {
    this.overlay?.setProgress(undefined);
    if (this.turn) {
      this.turn.error = { message: e.message, code: e.code };
      this.finishTurn();
    }
    if (e.code === "no_speech") {
      this.listenAgain();
      return;
    }
    if (this.ear?.kind === "local" && this.options.speech === "auto" && e.code === "provider" && browserSpeechSupport().stt) {
      this.emit("fallback", { from: "local", to: "browser", reason: e.message });
      this.ear.close();
      this.ear = new BrowserEar(this.earHandlers(), this.lang());
      try {
        await this.ear.open();
        this.overlay?.setMessage("Local speech didn't load, so the browser's is listening instead. Say that again.");
        this.earListen();
      } catch {
        this.fail(e.message, e.code);
      }
      return;
    }
    if (this.ear?.kind === "gateway" && this.options.speech === "auto" && (e.code === "provider" || e.code === "network") && browserSpeechSupport().stt) {
      this.emit("fallback", { from: "gateway", to: "browser", reason: e.message });
      this.ear.close();
      this.ear = new BrowserEar(this.earHandlers(), this.lang());
      try {
        await this.ear.open();
        this.overlay?.setMessage("Switched to the browser's free speech.");
        this.listenAgain();
        return;
      } catch (err) {
        e = err instanceof SpeechFailure ? err : e;
      }
    }
    this.fail(e.message, e.code);
    if (e.code === "denied" || e.code === "unsupported") this.closeMic();
    else this.listenAgain();
  }

  private makeVoice(useGateway: boolean): Voice | undefined {
    if (!this.options.speakBack) return undefined;
    if (useGateway && this.options.speech === "gateway") return new GatewayVoice(this.options.endpoint, this.fetcher()); // no browser speech at all
    const browser = new BrowserVoice(this.lang());
    if (!useGateway) return browser;
    return new FallbackVoice(new GatewayVoice(this.options.endpoint, this.fetcher()), browser, (reason) => this.emit("fallback", { from: "gateway", to: "browser", reason }));
  }

  /** Open the mic and listen hands-free. Call from a click or key press. */
  async start(): Promise<void> {
    const gen = ++this.startGen;
    const ui = this.ui();
    ui?.show();
    this.voice ??= this.makeVoice(this.options.speech === "gateway" || (this.options.speech === "auto" && this.gatewayOk !== false));
    this.voice?.unlock();
    if (this.options.feedback === "sounds" || this.options.feedback === "both") this.chimes.unlock();
    if (this.options.speech === "none") {
      ui?.focusInput();
      return;
    }
    const useGateway = this.options.speech === "gateway" || (this.options.speech === "auto" && (await this.gatewayStatus()));
    if (gen !== this.startGen) return; // stopped while we were checking
    if (!useGateway && this.voice?.kind === "gateway") this.voice = this.makeVoice(false);
    let local: typeof import("./local") | undefined;
    if (!useGateway && this.options.local !== false && (this.options.speech === "local" || this.options.speech === "auto")) {
      local = await import("./local").catch(() => undefined);
      if (gen !== this.startGen) return;
      if (local && !local.localSpeechSupport()) local = undefined;
      if (!local && this.options.speech === "local") {
        ui?.setMessage(this.options.typing === false ? "This browser can't run local speech." : "This browser can't run local speech. Type what you want instead.");
        ui?.focusInput();
        return;
      }
    }
    const support = browserSpeechSupport();
    if (!useGateway && !local && !support.stt) {
      ui?.setMessage(this.options.typing === false ? "This browser can't listen." : "This browser can't listen. Type what you want instead.");
      ui?.focusInput();
      return;
    }
    this.ear?.close();
    const ear: Ear = useGateway
      ? this.withHints(new GatewayEar(this.options.endpoint, this.earHandlers(), this.fetcher(), !this.handsfree, this.options.audioUpload ?? "wav"))
      : local
        ? this.withHints(new local.LocalEar(this.earHandlers(), !this.handsfree, { language: this.lang(), ...(this.options.local || {}) }))
        : new BrowserEar(this.earHandlers(), this.lang());
    this.ear = ear;
    try {
      await ear.open();
    } catch (e) {
      ear.close();
      if (this.ear === ear) this.ear = undefined;
      if (gen !== this.startGen) return;
      const err = e instanceof SpeechFailure ? e : new SpeechFailure("Couldn't start listening.", "unsupported");
      this.fail(err.message, err.code);
      ui?.focusInput();
      return;
    }
    // Stop was pressed while the permission prompt was open: release the mic we just got.
    if (gen !== this.startGen || this.ear !== ear) {
      ear.close();
      return;
    }
    this.micOpen = true;
    ui?.setMic(true);
    ui?.setMessage(this.held ? "" : this.readyMessage());
    this.emit("mic", { open: true });
    this.earListen();
    this.setState(!this.handsfree && this.held ? "hearing" : "listening");
  }

  private closeMic(): void {
    this.ear?.close();
    this.ear = undefined;
    if (this.micOpen) {
      this.micOpen = false;
      this.overlay?.setMic(false);
      this.emit("mic", { open: false });
    }
  }

  /** Close the mic, stop speaking and cancel any plan. */
  stop(): void {
    this.startGen++;
    this.held = false;
    this.handsfree = this.options.mode !== "push";
    this.interrupt();
    this.closeMic();
    this.overlay?.hide();
    this.setState("idle");
  }

  /** Stop speaking and cancel the plan, but keep listening. */
  interrupt(): void {
    this.runToken++;
    this.voice?.cancel();
    if (this.pending) {
      this.pending.resolve(false);
      this.pending = undefined;
      this.overlay?.endConfirm();
    }
    this.overlay?.highlight(undefined);
    this.listenAgain();
  }

  private listenAgain(): void {
    if (this.micOpen && this.ear) {
      this.earListen();
      this.setState("listening");
    } else this.setState("idle");
  }

  /** The app's own words: what's on screen, its commands, and any extra vocabulary it gave. */
  private withHints<T extends { keywords?: () => string[] }>(ear: T): T {
    if (this.options.speechHints !== false) ear.keywords = () => this.hintWords();
    return ear;
  }

  /** Short words and names worth hinting to the speech model: no emails, links or long numbers. */
  private hintWords(): string[] {
    const out = new Set<string>();
    for (const w of this.vocabulary()) {
      const t = w.trim().replace(/\s+/g, " ");
      if (t.length < 2 || t.length > 40 || /@|\d{4,}|https?:/i.test(t)) continue;
      out.add(t);
      if (out.size >= 150) break;
    }
    return [...out];
  }

  private vocabulary(): string[] {
    const words: string[] = [...(this.options.vocabulary ?? [])];
    for (const c of this.commands) {
      if (c.label) words.push(c.label);
      for (const p of c.phrases) words.push(p.replace(/\{[^}]*\}/g, " ").replace(/[()[\]|]/g, " "));
    }
    if (this.options.agent !== false && typeof document !== "undefined") {
      try {
        for (const c of snapshot({ root: this.options.root, allow: this.options.agent?.allow, deny: this.options.agent?.deny }).controls) {
          words.push(c.name);
          if (c.section) words.push(c.section);
        }
      } catch {
        /* no page */
      }
    }
    return words;
  }

  private get sounds(): boolean {
    return this.options.feedback === "sounds" || this.options.feedback === "both";
  }

  /** Speak without replacing the panel's message. */
  /** What the app wants spoken ("" for nothing) and shown (undefined to keep the text as it is). */
  private speakable(text: string): { say: string; show?: string } {
    if (!text || !this.options.beforeSpeak) return { say: text };
    let out: ReturnType<NonNullable<VoiceOptions["beforeSpeak"]>>;
    try {
      out = this.options.beforeSpeak(text);
    } catch {
      out = false;
    }
    if (out === false) return { say: "", show: NOT_READ };
    if (typeof out === "string") return { say: out, show: out };
    if (out && typeof out === "object") {
      const say = typeof out.say === "string" ? out.say : out.say === false ? "" : text;
      return { say, show: out.show ?? (out.say === false ? NOT_READ : say) };
    }
    return { say: text };
  }

  private async speakOnly(raw: string): Promise<void> {
    const { say: text, show } = this.speakable(raw);
    if (show !== undefined && show !== raw) this.overlay?.setMessage(show);
    if (!text || !this.voice) return;
    this.setState("speaking");
    this.earSpeaking();
    await this.voice.speak(text).catch(() => false);
  }

  private async say(raw: string): Promise<void> {
    const { say: text, show } = this.speakable(raw);
    this.overlay?.setMessage(show ?? raw);
    if (!text || !this.voice) return;
    const token = this.runToken;
    this.setState("speaking");
    this.earSpeaking();
    await this.voice.speak(text).catch(() => false);
    if (token !== this.runToken) return;
  }

  private fail(message: string, code: string): void {
    if (this.sounds) this.chimes.play("fail");
    this.overlay?.setMessage(message, true);
    this.emit("error", { message, code });
    if (this.turn) {
      this.turn.error = { message, code };
      this.finishTurn();
    }
  }

  private turn?: import("./types").VoiceTurn;
  private turnStart(): import("./types").VoiceTurn {
    if (!this.turn) this.turn = { startedAt: Date.now(), ms: 0, path: typeof location !== "undefined" ? location.pathname : undefined };
    return this.turn;
  }
  private finishTurn(): void {
    const t = this.turn;
    this.turn = undefined;
    if (!t || !this.options.record) return;
    t.ms = Date.now() - t.startedAt;
    this.emit("turn", t);
  }

  // Confirm ------------------------------------------------------------------

  /** Say yes to the step waiting for a confirm. */
  confirm(): void {
    const p = this.pending;
    this.pending = undefined;
    this.overlay?.endConfirm();
    p?.resolve(true);
  }

  /** Say no to the step waiting for a confirm. Cancels the rest of the plan. */
  cancel(): void {
    const p = this.pending;
    this.pending = undefined;
    this.overlay?.endConfirm();
    p?.resolve(false);
  }

  private ask(question: string, step: Step, control?: Control, stillSame?: () => boolean): Promise<boolean> {
    this.cancel(); // only one question at a time
    const answer = new Promise<boolean>((resolve) => {
      this.pending = { resolve, control };
    });
    this.setState("confirming");
    const { say: spoken, show } = this.speakable(question);
    this.overlay?.askConfirm(show === NOT_READ ? "Go ahead?" : (show ?? question));
    this.emit("confirm", { step, control, question });
    if (this.voice && spoken) {
      this.earSpeaking();
      void this.voice.speak(spoken).then(() => {
        if (this.pending && this.micOpen) this.earListen();
      });
    } else if (this.micOpen) this.earListen();
    // The confirm is bound to the exact element, its name and its context when it was asked.
    return answer.then((ok) => ok && (!stillSame || stillSame()));
  }

  // The pipeline ---------------------------------------------------------------

  /** Something the user said or typed. */
  async handleText(raw: string): Promise<void> {
    let text = applyCorrections(raw.trim(), this.options.corrections);
    if (this.options.autoCorrect !== false) text = fixMishears(text, this.vocabulary());
    if (!text) return;
    if (this.options.record) this.turnStart().heard = text;
    this.overlay?.setHeard(text);
    this.emit("heard", text);
    const n = normalise(text);
    if (this.pending) {
      if (NO.test(n)) {
        this.cancel();
        this.finishTurn();
        return;
      }
      if (YES.test(n)) {
        this.finishTurn();
        return this.confirm();
      }
      this.cancel(); // something else: drop the question and do the new thing
    }
    if (MIC_OFF.test(n)) {
      this.finishTurn();
      this.stop();
      return;
    }
    if (STOP.test(n)) {
      this.finishTurn();
      this.interrupt();
      this.overlay?.setMessage("Stopped.");
      return;
    }
    await this.run(text);
  }

  /** Plan and carry out one sentence. Resolves with the read-back. Also used for typed input and tests. */
  async run(utterance: string): Promise<string> {
    this.cancel(); // a new request drops any question still waiting
    const token = ++this.runToken;
    const live = () => token === this.runToken;
    this.utterance = utterance;
    this.voice?.cancel();
    this.ear?.pause();
    this.setState("thinking");
    const agent = this.options.agent === false ? undefined : (this.options.agent ?? {});
    const snapOpts = { root: this.options.root, allow: agent?.allow, deny: agent?.deny };
    const snap = snapshot(snapOpts);
    let plan: Plan & { say?: string; more?: boolean } = agent
      ? planLocal({ utterance, snapshot: snap, commands: this.commands, maxSteps: agent.maxSteps })
      : (() => {
          const m = matchCommand(utterance, this.commands);
          return m ? { steps: [{ action: "command" as const, name: m.command.id, args: m.slots }], confidence: 1, source: "command" as const } : { steps: [], confidence: 0, source: "local" as const };
        })();

    const wantModel = this.options.planner === "model" || (this.options.planner === "auto" && plan.confidence < 0.8);
    let serverSays: string | undefined;
    if (wantModel && agent && this.options.speech !== "none" && !(this.options.speech === "local" && this.options.planner !== "model") && (this.options.planner === "model" || (await this.gatewayStatus()))) {
      try {
        const modelPlan = await planWithModel(this.options.endpoint, utterance, snap, this.commands, this.fetcher(), undefined, this.options.beforePlan, { tools: this.toolUse });
        if (modelPlan.steps.length && (this.options.planner === "model" || modelPlan.confidence >= plan.confidence)) plan = modelPlan;
        else if (!modelPlan.steps.length) serverSays = modelPlan.say;
      } catch (e) {
        if (e instanceof PlanError) serverSays = e.message; // keep the local plan, but say why the server didn't help
      }
    }
    if (token !== this.runToken) return "";
    this.emit("plan", plan);

    if (!plan.steps.length) {
      const msg = serverSays ?? (plan.unresolved?.length ? `Sorry, I couldn't find how to "${plan.unresolved[0]}" on this page.` : "Sorry, I didn't get that.");
      this.fail(msg, "no_plan");
      if (this.sounds && this.options.feedback === "sounds") this.overlay?.setMessage(msg, true);
      else await this.say(msg);
      if (token === this.runToken) this.listenAgain();
      return msg;
    }

    const done: string[] = [];
    const ctx: ResolveContext = {};
    let stopped: string | undefined;
    let failedStep = false;
    this.answers = [];
    this.setState("acting");
    const maxSteps = agent?.maxSteps ?? 8;
    const steps: Step[] = [];
    const results: { step: Step; outcome: StepOutcome }[] = [];
    let says = plan.say;
    // A request like "add domain example.com" opens a dialog first, then fills it: plan again on the new page.
    for (let round = 0; ; round++) {
      const batch = plan.steps.slice(0, Math.max(0, maxSteps - steps.length));
      for (const step of batch) {
        if (token !== this.runToken) return "";
        const i = steps.length;
        steps.push(step);
        try {
          const desc = await this.runStep(step, i, ctx, snapOpts, agent, live);
          if (desc === null) {
            stopped = DECLINED;
            results.push({ step, outcome: "declined" });
            break;
          }
          if (desc) done.push(desc);
          results.push({ step, outcome: "done" });
        } catch (e) {
          results.push({ step, outcome: "failed" });
          stopped = e instanceof StepError ? e.message : e instanceof Error ? e.message : "Something went wrong.";
          failedStep = true;
          this.fail(stopped, e instanceof StepError ? e.code : "step_failed");
          break;
        }
        if (token !== this.runToken) return "";
        this.setState("acting");
        await settle(document, agent?.settleMs ?? 120);
      }
      if (stopped || !plan.more || round >= MAX_ROUNDS - 1 || steps.length >= maxSteps) break;
      this.setState("thinking");
      await settle(document, Math.max(agent?.settleMs ?? 120, 250)); // let the dialog finish opening
      if (token !== this.runToken) return "";
      try {
        plan = await planWithModel(this.options.endpoint, utterance, snapshot(snapOpts), this.commands, this.fetcher(), undefined, this.options.beforePlan, { tools: this.toolUse, done: steps.map((s) => [s.action, s.target ?? s.name, s.value != null ? `"${s.value}"` : ""].filter(Boolean).join(" ")) });
      } catch (e) {
        stopped = e instanceof PlanError ? e.message : "I couldn't work out the rest.";
        break;
      }
      if (token !== this.runToken) return "";
      if (plan.say) says = says ? `${says} ${plan.say}` : plan.say;
      if (!plan.steps.length) {
        if (!plan.say) stopped = "I couldn't work out the rest.";
        break;
      }
      this.emit("plan", plan);
      this.setState("acting");
    }
    this.overlay?.highlight(undefined);
    if (token !== this.runToken) return "";

    if (plan.unresolved?.length && !stopped) stopped = `I couldn't work out "${plan.unresolved[0]}".`;
    const said = readBack(done, stopped, says);
    this.emit("done", { said, steps, results });
    if (this.turn) {
      Object.assign(this.turn, { plan, results, said });
      this.finishTurn();
    }
    if (this.sounds) {
      if (!stopped) this.chimes.play("ok");
      else if (!failedStep && stopped !== DECLINED) this.chimes.play("fail"); // a failed step already played it
    }
    if (this.options.feedback === "sounds") {
      this.overlay?.setMessage(said, !!stopped && stopped !== DECLINED);
      // Quiet mode speaks only answers the user asked for (a command's say(), a read-only tool's
      // reply such as what's due). The model's own summary ("Opening Brand.") is commentary: shown, not spoken.
      const failed = !!stopped && stopped !== DECLINED;
      const answer = [...this.answers, failed && this.options.speakErrors ? stopped : ""].filter(Boolean).join(" ");
      if (answer) await this.speakOnly(answer);
    } else await this.say(said);
    if (token === this.runToken) this.listenAgain();
    return said;
  }

  private get toolUse(): ToolUse {
    const t = this.options.tools;
    return t === true ? "all" : t === "read" ? "read" : "none";
  }

  /** Returns a description, "" for nothing to say, or null when the user said no. */
  /** Go to a same-site path only. Returns false for anything else. */
  private go(path: string): boolean {
    if (!/^\/(?![\/\\])/.test(path)) return false;
    if (this.options.navigate) this.options.navigate(path);
    else if (typeof location !== "undefined") location.assign(path);
    return true;
  }

  /** The app's veto. Returns null to decline quietly; throws to stop with the app's message. */
  private async vetted(step: Step, control: Control | undefined): Promise<boolean> {
    if (!this.options.beforeStep) return true;
    let out: boolean | string | void;
    try {
      out = await this.options.beforeStep(step, control);
    } catch (e) {
      // The app's own check failed: stop, and say so rather than pretending the user declined.
      const reason = e instanceof Error && e.message && e.message.length <= 200 ? e.message : "That step was blocked.";
      throw new StepError(reason, "before_step_failed");
    }
    if (typeof out === "string") throw new StepError(out, "vetoed");
    return out !== false;
  }

  private async runStep(step: Step, index: number, ctx: ResolveContext, snapOpts: Parameters<typeof snapshot>[0], agent: AgentOptions | undefined, live: () => boolean): Promise<string | null> {
    if (step.action === "say") return step.value ?? "";
    if ((step.action === "command" || step.action === "tool") && !(await this.vetted(step, undefined))) return null;
    if (step.action === "command") {
      const command = this.commands.find((c) => c.id === step.name);
      if (!command) throw new StepError(`There's no "${step.name}" command.`, "no_command");
      this.emit("step", { step, index });
      const label = command.label ?? command.id;
      // Delete and pay words always ask; other risk words ask unless the developer said "safe".
      const wordRisk = riskOfText(`${label} ${command.id} ${command.phrases.join(" ")}`);
      const needsYes = wordRisk === "always" || command.risk === "confirm" || (command.risk === undefined && wordRisk === "confirm");
      if (needsYes && !(await this.ask(`${label}?`, step))) return null;
      if (!live()) return "";
      let spoken = "";
      await command.run({
        slots: (step.args as Record<string, string>) ?? {},
        utterance: this.utterance,
        say: (t) => (spoken = t),
        callTool: async (name, args = {}) => {
          const res = await this.fetcher()(`${this.options.endpoint}/tool`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name, args, confirmed: true }) });
          const data = (await res.json().catch(() => ({}))) as { say?: string; result?: unknown; open?: string; error?: string };
          if (!res.ok) throw new StepError(data.error ?? `${name} didn't work.`, "tool_failed");
          return data;
        },
        navigate: (path) => this.go(path),
      });
      if (spoken) this.answers.push(spoken); // something the user asked to hear
      return spoken || `done: ${label}`;
    }
    if (step.action === "tool") {
      this.emit("step", { step, index });
      const readOnly = step.readOnly === true || !!this.options.readOnlyTools?.includes(step.name ?? "");
      const question = step.question ?? `${step.label ?? `Run ${step.name}`}${describeArgs(step.args)}?`;
      if (!readOnly && !(await this.ask(question, step))) return null;
      if (!live()) return "";
      const res = await this.fetcher()(`${this.options.endpoint}/tool`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name: step.name, args: step.args ?? {}, confirmed: !readOnly, meta: step.meta }) });
      const data = (await res.json().catch(() => ({}))) as { say?: string; error?: string; open?: string };
      if (!res.ok) throw new StepError(data.error ?? `${step.name} didn't work.`, "tool_failed");
      if (typeof data.open === "string" && live() && this.go(data.open) && !data.say) return `opened ${data.open}`;
      if (readOnly && data.say) this.answers.push(data.say); // an answer, e.g. what's due
      return data.say ?? `done: ${step.name}`;
    }

    // A page step: read the page fresh, so a page change since planning is seen.
    const snap = snapshot(snapOpts);
    const found = step.action === "scroll" && !step.target && step.id == null ? undefined : resolve(step, snap, ctx);
    if (!found && !(step.action === "scroll" && !step.target)) throw new StepError(`I couldn't find ${step.target ? `"${step.target}"` : "that"} on this page.`, "not_found");
    const control = found?.control;
    if (control?.sensitive && (step.action === "type" || step.action === "set")) throw new StepError(`I don't type into ${control.label}. Please do that one yourself.`, "sensitive");
    if (control && agent?.requireMention !== false && this.utterance && changesChoice(step, control) && !mentioned(this.utterance, control, step.value)) {
      throw new StepError(`You didn't mention ${control.label}, so I left it alone.`, "not_mentioned");
    }
    if (!(await this.vetted(step, control))) return null;
    this.overlay?.highlight(control?.el);
    this.emit("step", { step, control, index });
    const risk = assess(step, control, { trust: agent?.trust, riskWords: agent?.riskWords });
    if (risk !== "safe") {
      const verb = step.action === "navigate" || step.action === "click" ? "Click" : "Change";
      const before = control ? fingerprint(control) : "";
      const stillSame = () => {
        if (!control) return true;
        if (!control.el.isConnected) return false;
        const fresh = snapshot(snapOpts).controls.find((c) => c.el === control.el);
        return !!fresh && !fresh.disabled && fingerprint(fresh) === before;
      };
      const submit = !!control && step.action === "click" && isDialogSubmit(control.el, control.name);
      if (submit) {
        // Don't offer to submit a form that's still empty: say what to fill in instead.
        const empty = emptyDialog(control!, snapOpts);
        if (empty) throw new StepError(`Say what to put in ${empty} first.`, "empty_form");
      }
      const question = submit ? submitQuestion(control!, snapOpts) : `${verb} "${control?.label}"?`;
      if (!(await this.ask(question, step, control, stillSame))) return null;
      this.setState("acting");
    }
    if (!live()) return "";
    const desc = await perform(step, control, live);
    if (control) ctx.lastSection = control.role === "heading" || control.role === "region" ? control.name : control.section;
    return desc;
  }

  destroy(): void {
    this.stop();
    this.overlay?.destroy();
    this.overlay = undefined;
    if (typeof window !== "undefined") {
      window.removeEventListener("keydown", this.keyHandler);
      window.removeEventListener("keyup", this.keyUpHandler);
      window.removeEventListener("blur", this.blurHandler);
    }
    this.handlers = {};
    this.chimes.close();
  }
}

/** What a confirm is bound to: the name, where it goes, and the row or card it sits in. */
function fingerprint(c: Control): string {
  const el = c.el;
  const row = el.closest("tr,li,article,[role=row],[role=listitem],[data-id],[data-key]");
  const form = (el as HTMLButtonElement).form;
  return [
    accessibleName(el),
    el.getAttribute("href") ?? "",
    el.getAttribute("formaction") ?? "",
    form?.getAttribute("action") ?? "",
    c.testId ?? "",
    row?.getAttribute("data-id") ?? row?.getAttribute("data-key") ?? "",
    row ? visibleText(row).slice(0, 300) : "",
  ].join("|");
}

/** The first text field's label when a dialog's text fields are all still empty. */
function emptyDialog(button: Control, snapOpts: Parameters<typeof snapshot>[0]): string | undefined {
  const dialog = button.el.closest("dialog,[role=dialog],[role=alertdialog]");
  if (!dialog) return undefined;
  const fields = snapshot({ ...snapOpts, root: dialog, modalScope: false }).controls.filter((f) => f.role === "textbox" && !f.disabled && !(f.el as HTMLInputElement).readOnly);
  if (!fields.length || fields.some((f) => f.value)) return undefined;
  const el = fields[0]!.el as HTMLInputElement;
  if (el.type === "date" || el.type === "search") return undefined;
  return fields[0]!.label;
}

/** "Add domain with Domain coffeeshop.com.au?": what a dialog will submit, sensitive fields left out. */
function submitQuestion(button: Control, snapOpts: Parameters<typeof snapshot>[0]): string {
  const dialog = button.el.closest("dialog,[role=dialog],[role=alertdialog]");
  const parts: string[] = [];
  if (dialog) {
    for (const f of snapshot({ ...snapOpts, root: dialog, modalScope: false }).controls) {
      if (f.sensitive || f.el === button.el) continue;
      if ((f.role === "textbox" || f.role === "combobox") && f.value) {
        const v = f.value.slice(0, 60);
        // A dropdown often shows its value as its name ("No venture"): say it once.
        parts.push(normalise(f.label).includes(normalise(v)) ? f.label : `${f.label} ${v}`);
      }
      else if (f.role === "slider" && (f.valueText ?? f.value)) parts.push(`${f.label} ${f.valueText ?? f.value}`);
      else if ((f.role === "checkbox" || f.role === "switch") && f.checked) parts.push(`${f.label} on`);
      else if (f.role === "radio" && f.checked) parts.push(f.label);
    }
  }
  const shown = parts.slice(0, 4);
  return `${button.label}${shown.length ? ` with ${listJoin(shown)}${parts.length > shown.length ? " and more" : ""}` : ""}?`;
}

function describeArgs(args: Record<string, unknown> | undefined): string {
  const parts = Object.entries(args ?? {})
    .filter(([, v]) => v !== undefined && v !== "")
    .map(([k, v]) => `${k} ${typeof v === "string" ? `"${v.slice(0, 60)}"` : JSON.stringify(v).slice(0, 60)}`);
  return parts.length ? ` with ${parts.join(", ")}` : "";
}

function capitalise(s: string): string {
  return s ? s[0]!.toUpperCase() + s.slice(1) : s;
}

/** A short read-back: "Went to Brand concepts, set Creativity to Wild and clicked Generate concepts." */
export function readBack(done: string[], stopped?: string, extra?: string): string {
  const parts: string[] = [];
  if (done.length) {
    const text = capitalise(listJoin(done));
    parts.push(/[.!?]$/.test(text) ? text : `${text}.`);
  }
  if (stopped) parts.push(stopped);
  if (extra) parts.push(extra);
  return parts.join(" ") || "Done.";
}

export function createVoice(options?: VoiceOptions): VoiceController {
  return new VoiceController(options);
}
