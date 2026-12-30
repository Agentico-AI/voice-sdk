/**
 * Where the demo keeps its counters. Only numbers and short flags go in here: never audio,
 * transcripts, page text or raw IP addresses.
 */

export type Budget = Record<"transcribe" | "plan" | "speak", number>;

/** The counter keys for one paid call. Every key shares the {vd} hash tag, so one Redis script can touch them all. */
export interface AdmitKeys {
  rawIp: string;
  rawSession: string;
  cmdMinuteIp: string;
  cmdMinuteSession: string;
  cmdDayIp: string;
  cmdDaySession: string;
  /** The session's open command: what's left of its per-command budget. */
  group: string;
  paid: string;
}

export interface AdmitArgs {
  kind: string;
  callsPerMinute: number;
  commandsPerMinute: number;
  commandsPerDay: number;
  dailyCalls: number;
  groupSeconds: number;
  budget: Budget;
}

export type AdmitCode = "rate-calls" | "rate-minute" | "rate-day" | "cap";
export type AdmitResult = { ok: true; grouped: boolean; paid: number } | { ok: false; code: AdmitCode };

export interface CounterStore {
  /**
   * Check and count one paid call in a single step (one Redis round trip, atomic):
   * the raw call backstop, then whether it fits the session's open command, else the command
   * limits, then the daily cap. Every attempt counts, refused ones included.
   */
  admit(keys: AdmitKeys, args: AdmitArgs): Promise<AdmitResult>;
  /** Add one to a counter and return the new value. It expires ttlSeconds after it was made. */
  incr(key: string, ttlSeconds: number): Promise<number>;
  get(key: string): Promise<number>;
  /** Set a short-lived flag. True if it was set now, false if it was already there. */
  flag(key: string, ttlSeconds: number): Promise<boolean>;
  /** True when every server instance shares the counters (Redis), false for memory. */
  readonly shared: boolean;
}

/** In-memory counters for dev and tests. Each server instance has its own, so production won't use it for paid calls. */
export class MemoryStore implements CounterStore {
  readonly shared = false;
  private counts = new Map<string, { n: number; until: number }>();
  private groups = new Map<string, { left: Record<string, number>; until: number }>();
  constructor(private now: () => number = Date.now) {}

  private live(key: string) {
    const e = this.counts.get(key);
    if (e && e.until <= this.now()) {
      this.counts.delete(key);
      return undefined;
    }
    return e;
  }

  async incr(key: string, ttlSeconds: number): Promise<number> {
    const e = this.live(key);
    if (e) return ++e.n;
    this.counts.set(key, { n: 1, until: this.now() + ttlSeconds * 1000 });
    this.sweep();
    return 1;
  }

  async get(key: string): Promise<number> {
    return this.live(key)?.n ?? 0;
  }

  async flag(key: string, ttlSeconds: number): Promise<boolean> {
    if (this.live(key)) return false;
    this.counts.set(key, { n: 1, until: this.now() + ttlSeconds * 1000 });
    return true;
  }

  // The same steps as ADMIT_LUA below, so tests of this cover the logic Redis runs.
  async admit(k: AdmitKeys, a: AdmitArgs): Promise<AdmitResult> {
    if ((await this.incr(k.rawIp, 70)) > a.callsPerMinute) return { ok: false, code: "rate-calls" };
    if ((await this.incr(k.rawSession, 70)) > a.callsPerMinute) return { ok: false, code: "rate-calls" };
    let g = this.groups.get(k.group);
    if (g && g.until <= this.now()) {
      this.groups.delete(k.group);
      g = undefined;
    }
    const grouped = !!g && (g.left[a.kind] ?? 0) > 0;
    if (!grouped) {
      if ((await this.incr(k.cmdMinuteIp, 70)) > a.commandsPerMinute) return { ok: false, code: "rate-minute" };
      if ((await this.incr(k.cmdMinuteSession, 70)) > a.commandsPerMinute) return { ok: false, code: "rate-minute" };
      if ((await this.incr(k.cmdDayIp, 90_000)) > a.commandsPerDay) return { ok: false, code: "rate-day" };
      if ((await this.incr(k.cmdDaySession, 90_000)) > a.commandsPerDay) return { ok: false, code: "rate-day" };
    }
    const paid = await this.incr(k.paid, 172_800);
    if (paid > a.dailyCalls) return { ok: false, code: "cap" };
    if (grouped) g!.left[a.kind]!--;
    else {
      const left: Record<string, number> = { ...a.budget };
      left[a.kind] = (left[a.kind] ?? 0) - 1;
      this.groups.set(k.group, { left, until: this.now() + a.groupSeconds * 1000 });
    }
    return { ok: true, grouped, paid };
  }

  private sweep() {
    if (this.counts.size < 5000) return;
    const now = this.now();
    for (const [key, v] of this.counts) if (v.until <= now) this.counts.delete(key);
    for (const [key, v] of this.groups) if (v.until <= now) this.groups.delete(key);
  }
}

/** One atomic script: the same steps as MemoryStore.admit. Returns {1, grouped, paid} or {0, code}. */
export const ADMIT_LUA = `
local function incr(k, ttl)
  local n = redis.call('INCR', k)
  if n == 1 then redis.call('EXPIRE', k, ttl) end
  return n
end
local kind = ARGV[1]
local callsPerMinute, cmdPerMinute, cmdPerDay = tonumber(ARGV[2]), tonumber(ARGV[3]), tonumber(ARGV[4])
local dailyCalls, groupSeconds = tonumber(ARGV[5]), tonumber(ARGV[6])
if incr(KEYS[1], 70) > callsPerMinute then return {0, 'rate-calls'} end
if incr(KEYS[2], 70) > callsPerMinute then return {0, 'rate-calls'} end
local left = tonumber(redis.call('HGET', KEYS[7], kind) or '0') or 0
local grouped = left > 0
if not grouped then
  if incr(KEYS[3], 70) > cmdPerMinute then return {0, 'rate-minute'} end
  if incr(KEYS[4], 70) > cmdPerMinute then return {0, 'rate-minute'} end
  if incr(KEYS[5], 90000) > cmdPerDay then return {0, 'rate-day'} end
  if incr(KEYS[6], 90000) > cmdPerDay then return {0, 'rate-day'} end
end
local paid = incr(KEYS[8], 172800)
if paid > dailyCalls then return {0, 'cap'} end
if grouped then
  redis.call('HINCRBY', KEYS[7], kind, -1)
else
  redis.call('DEL', KEYS[7])
  redis.call('HSET', KEYS[7], 'transcribe', ARGV[7], 'plan', ARGV[8], 'speak', ARGV[9])
  redis.call('HINCRBY', KEYS[7], kind, -1)
  redis.call('EXPIRE', KEYS[7], groupSeconds)
end
return {1, grouped and 1 or 0, paid}
`;

type Fetch = typeof fetch;

/**
 * Upstash Redis (or Vercel KV, which is Upstash underneath) over its REST API, so no extra
 * package is needed. Reads UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN, or
 * KV_REST_API_URL and KV_REST_API_TOKEN.
 */
export class RedisRestStore implements CounterStore {
  readonly shared = true;
  constructor(
    private url: string,
    private token: string,
    private doFetch: Fetch = (...a) => fetch(...a),
  ) {}

  private async pipeline(commands: (string | number)[][]): Promise<unknown[]> {
    const res = await this.doFetch(`${this.url.replace(/\/$/, "")}/pipeline`, {
      method: "POST",
      headers: { authorization: `Bearer ${this.token}`, "content-type": "application/json" },
      body: JSON.stringify(commands),
      signal: AbortSignal.timeout(3000),
      cache: "no-store",
    });
    if (!res.ok) throw new Error(`Counter store answered ${res.status}`);
    const out = (await res.json()) as { result?: unknown; error?: string }[];
    return out.map((r) => {
      if (r.error) throw new Error("Counter store error");
      return r.result;
    });
  }

  async admit(k: AdmitKeys, a: AdmitArgs): Promise<AdmitResult> {
    const keys = [k.rawIp, k.rawSession, k.cmdMinuteIp, k.cmdMinuteSession, k.cmdDayIp, k.cmdDaySession, k.group, k.paid];
    const args = [a.kind, a.callsPerMinute, a.commandsPerMinute, a.commandsPerDay, a.dailyCalls, a.groupSeconds, a.budget.transcribe, a.budget.plan, a.budget.speak];
    const [r] = await this.pipeline([["EVAL", ADMIT_LUA, keys.length, ...keys, ...args.map(String)]]);
    const out = r as [number, string | number, number?];
    if (Number(out[0]) === 1) return { ok: true, grouped: Number(out[1]) === 1, paid: Number(out[2]) };
    return { ok: false, code: String(out[1]) as AdmitCode };
  }

  async incr(key: string, ttlSeconds: number): Promise<number> {
    const [n] = await this.pipeline([
      ["INCR", key],
      ["EXPIRE", key, ttlSeconds, "NX"],
    ]);
    return Number(n);
  }

  async get(key: string): Promise<number> {
    const [n] = await this.pipeline([["GET", key]]);
    return n == null ? 0 : Number(n);
  }

  async flag(key: string, ttlSeconds: number): Promise<boolean> {
    const [r] = await this.pipeline([["SET", key, "1", "EX", ttlSeconds, "NX"]]);
    return r === "OK";
  }
}

/** Redis when its env vars are there, memory otherwise. */
export function storeFromEnv(env: Record<string, string | undefined> = process.env): CounterStore {
  const url = env.UPSTASH_REDIS_REST_URL ?? env.KV_REST_API_URL;
  const token = env.UPSTASH_REDIS_REST_TOKEN ?? env.KV_REST_API_TOKEN;
  if (url && token) return new RedisRestStore(url, token);
  return new MemoryStore();
}
