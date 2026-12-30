import type { AdmitCode, Budget, CounterStore } from "./store";

/**
 * Spend and abuse limits for the demo's paid "Best accuracy" mode.
 *
 * A command is one request from the visitor. Saying something makes a transcribe call, then a
 * plan call, sometimes another plan for a dialog, and maybe a spoken reply. So each command gets
 * a small, fixed budget of follow-up calls (1 transcribe, 3 plans, 2 speech chunks) for a short
 * time. Any call that doesn't fit the open command's budget is a new command and counts against
 * 10 a minute and 50 a day, whatever kind of call it is. A raw cap of 30 calls a minute sits
 * underneath as a backstop.
 */

export type PaidKind = "transcribe" | "plan" | "speak" | "tool";

export interface Limits {
  commandsPerMinute: number;
  commandsPerDay: number;
  /** Raw paid calls a minute, per IP and per session. */
  callsPerMinute: number;
  /** How long a command's follow-up budget stays open. */
  groupSeconds: number;
  /** Follow-up calls one command may make, counting the call that opened it. */
  budget: Budget;
  /** Paid calls a day across the whole demo. 0 turns paid mode off. */
  dailyCalls: number;
}

export const DEFAULT_LIMITS: Limits = {
  commandsPerMinute: 10,
  commandsPerDay: 50,
  callsPerMinute: 30,
  groupSeconds: 20,
  budget: { transcribe: 1, plan: 3, speak: 2 },
  dailyCalls: 0,
};

/** VOICE_DEMO_DAILY_CALLS, default 0 (paid mode off). Anything that isn't a whole number is 0. */
export function dailyCallsFromEnv(env: Record<string, string | undefined> = process.env): number {
  const raw = env.VOICE_DEMO_DAILY_CALLS?.trim();
  if (!raw || !/^\d+$/.test(raw)) return 0;
  return Math.min(Number(raw), 1_000_000);
}

export type RefusalCode = "off" | AdmitCode;

export interface Refusal {
  ok: false;
  code: RefusalCode;
  status: number;
  message: string;
}

export type Decision = { ok: true; newCommand: boolean; paid: number } | Refusal;

export const MESSAGES: Record<RefusalCode, string> = {
  off: "Best accuracy is switched off on this demo right now, so it's back on Local mode.",
  cap: "The demo has used today's Best accuracy calls, so it's back on Local mode. Try that again.",
  "rate-minute": "That's 10 commands this minute. Give it a minute and try again.",
  "rate-day": "That's 50 Best accuracy commands for today. Local mode still works.",
  "rate-calls": "That's a lot of requests in a minute. Give it a moment and try again.",
};

/** These codes switch the browser back to Local mode. */
export const FALLBACK_CODES: string[] = ["off", "cap", "rate-day", "bot", "session"];

export const refusal = (code: RefusalCode): Refusal => ({ ok: false, code, status: code.startsWith("rate") ? 429 : 402, message: MESSAGES[code] });

export interface Who {
  /** Hashed IP, never the raw address. */
  ip: string;
  /** Server-issued session id from the signed cookie. */
  session: string;
}

export interface GuardOptions {
  store: CounterStore;
  limits?: Partial<Limits>;
  now?: () => number;
  /** Extra conditions for paid mode, e.g. production needs Redis, BotID and a hashing secret. */
  ready?: () => boolean;
}

export class DemoGuard {
  readonly limits: Limits;
  private store: CounterStore;
  private now: () => number;
  private ready: () => boolean;

  constructor(o: GuardOptions) {
    this.store = o.store;
    this.limits = { ...DEFAULT_LIMITS, ...o.limits, budget: { ...DEFAULT_LIMITS.budget, ...o.limits?.budget } };
    this.now = o.now ?? Date.now;
    this.ready = o.ready ?? (() => true);
  }

  /** Is paid mode on at all? */
  get enabled(): boolean {
    return this.limits.dailyCalls > 0 && this.ready();
  }

  day(): string {
    return new Date(this.now()).toISOString().slice(0, 10);
  }

  /** Decide whether one paid call may go ahead, and count it. One store round trip. */
  async admit(kind: PaidKind, who: Who): Promise<Decision> {
    if (!this.enabled) return refusal("off");
    const l = this.limits;
    const day = this.day();
    const minute = Math.floor(this.now() / 60_000);
    const ip = `ip:${who.ip}`;
    const s = `s:${who.session}`;
    const r = await this.store.admit(
      {
        rawIp: `{vd}:calls:${ip}:${minute}`,
        rawSession: `{vd}:calls:${s}:${minute}`,
        cmdMinuteIp: `{vd}:cmd:m:${ip}:${minute}`,
        cmdMinuteSession: `{vd}:cmd:m:${s}:${minute}`,
        cmdDayIp: `{vd}:cmd:d:${ip}:${day}`,
        cmdDaySession: `{vd}:cmd:d:${s}:${day}`,
        group: `{vd}:group:${s}`,
        paid: `{vd}:paid:${day}`,
      },
      { kind, callsPerMinute: l.callsPerMinute, commandsPerMinute: l.commandsPerMinute, commandsPerDay: l.commandsPerDay, dailyCalls: l.dailyCalls, groupSeconds: l.groupSeconds, budget: l.budget },
    );
    if (!r.ok) return refusal(r.code);
    return { ok: true, newCommand: !r.grouped, paid: r.paid };
  }

  /** Count a refusal for the abuse log (counts only). */
  async countRefusal(code: string): Promise<number> {
    return this.store.incr(`{vd}:refused:${this.day()}:${code}`, 172_800);
  }

  async paidToday(): Promise<number> {
    return this.store.get(`{vd}:paid:${this.day()}`);
  }
}
