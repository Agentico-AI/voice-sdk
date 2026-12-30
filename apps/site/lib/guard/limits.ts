import type { CounterStore } from "./store";

/**
 * Spend and abuse limits for the demo's paid "Best accuracy" mode.
 *
 * A command is one request from the visitor. A spoken command can make more than one paid call
 * (transcribe, then plan, sometimes a second plan for a dialog), so calls from the same session
 * within a few seconds of a new command count as part of it. A hard cap on raw calls a minute
 * stops anyone using that grouping to get free calls.
 */

export type PaidKind = "transcribe" | "plan" | "speak" | "tool";

export interface Limits {
  commandsPerMinute: number;
  commandsPerDay: number;
  /** Raw paid calls a minute, per IP and per session. A backstop under the command limits. */
  callsPerMinute: number;
  /** Calls this many seconds after a new command count as part of it. */
  groupSeconds: number;
  /** Paid calls a day across the whole demo. 0 turns paid mode off. */
  dailyCalls: number;
}

export const DEFAULT_LIMITS: Limits = { commandsPerMinute: 10, commandsPerDay: 50, callsPerMinute: 30, groupSeconds: 8, dailyCalls: 0 };

/** VOICE_DEMO_DAILY_CALLS, default 0 (paid mode off). Anything that isn't a whole number is 0. */
export function dailyCallsFromEnv(env: Record<string, string | undefined> = process.env): number {
  const raw = env.VOICE_DEMO_DAILY_CALLS?.trim();
  if (!raw || !/^\d+$/.test(raw)) return 0;
  return Math.min(Number(raw), 1_000_000);
}

export type RefusalCode = "off" | "cap" | "rate-minute" | "rate-day" | "rate-calls";

export interface Refusal {
  ok: false;
  code: RefusalCode;
  status: number;
  message: string;
}

export type Decision = { ok: true; newCommand: boolean } | Refusal;

export const MESSAGES: Record<RefusalCode, string> = {
  off: "Best accuracy is switched off on this demo right now, so it's back on Local mode.",
  cap: "The demo has used today's Best accuracy calls, so it's back on Local mode. Try that again.",
  "rate-minute": "That's 10 commands this minute. Give it a minute and try again.",
  "rate-day": "That's 50 Best accuracy commands for today. Local mode still works.",
  "rate-calls": "That's a lot of requests in a minute. Give it a moment and try again.",
};

/** The cap codes switch the browser back to Local mode. */
export const FALLBACK_CODES: RefusalCode[] = ["off", "cap", "rate-day"];

const refuse = (code: RefusalCode): Refusal => ({ ok: false, code, status: code.startsWith("rate") ? 429 : 402, message: MESSAGES[code] });

export interface Who {
  /** Hashed IP, never the raw address. */
  ip: string;
  /** Random id the browser keeps for this tab session. Optional: the IP limits apply without it. */
  session?: string;
}

export interface GuardOptions {
  store: CounterStore;
  limits?: Partial<Limits>;
  now?: () => number;
  /** Production refuses paid calls when the counters aren't shared between server instances. */
  requireSharedStore?: boolean;
}

export class DemoGuard {
  readonly limits: Limits;
  private store: CounterStore;
  private now: () => number;
  private requireShared: boolean;

  constructor(o: GuardOptions) {
    this.store = o.store;
    this.limits = { ...DEFAULT_LIMITS, ...o.limits };
    this.now = o.now ?? Date.now;
    this.requireShared = o.requireSharedStore ?? false;
  }

  /** Is paid mode on at all? */
  get enabled(): boolean {
    return this.limits.dailyCalls > 0 && (!this.requireShared || this.store.shared);
  }

  day(): string {
    return new Date(this.now()).toISOString().slice(0, 10);
  }

  private minute(): number {
    return Math.floor(this.now() / 60_000);
  }

  /** Decide whether one paid call may go ahead, and count it if so. */
  async admit(kind: PaidKind, who: Who): Promise<Decision> {
    if (!this.enabled) return refuse("off");
    const l = this.limits;
    const day = this.day();
    const minute = this.minute();
    const ids = [`ip:${who.ip}`, ...(who.session ? [`s:${who.session}`] : [])];

    // 1. The backstop: raw calls a minute.
    for (const id of ids) {
      if ((await this.store.incr(`vd:calls:${id}:${minute}`, 70)) > l.callsPerMinute) return refuse("rate-calls");
    }

    // 2. Commands. Speech replies belong to the command that asked for them.
    const turnKey = `vd:turn:${ids.at(-1)}`;
    const grouped = kind === "speak" || (await this.store.has(turnKey));
    if (!grouped) {
      for (const id of ids) {
        if ((await this.store.incr(`vd:cmd:m:${id}:${minute}`, 70)) > l.commandsPerMinute) return refuse("rate-minute");
        if ((await this.store.incr(`vd:cmd:d:${id}:${day}`, 90_000)) > l.commandsPerDay) return refuse("rate-day");
      }
      // Only an admitted command opens a group, so refused ones can't hide calls behind it.
    }

    // 3. The whole demo's daily spend cap.
    if ((await this.store.incr(`vd:paid:${day}`, 172_800)) > l.dailyCalls) return refuse("cap");
    if (!grouped) await this.store.flag(turnKey, l.groupSeconds);
    return { ok: true, newCommand: !grouped };
  }

  /** Count a refusal for the abuse log (counts only). */
  async countRefusal(code: RefusalCode | "bot" | "too-big"): Promise<number> {
    return this.store.incr(`vd:refused:${this.day()}:${code}`, 172_800);
  }

  /** Today's paid calls so far. */
  async paidToday(): Promise<number> {
    return this.store.get(`vd:paid:${this.day()}`);
  }
}
