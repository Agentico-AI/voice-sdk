/**
 * Where the demo keeps its counters. Only numbers and short flags go in here: never audio,
 * transcripts, page text or raw IP addresses.
 */
export interface CounterStore {
  /** Add one to a counter and return the new value. The counter expires ttlSeconds after it was first made. */
  incr(key: string, ttlSeconds: number): Promise<number>;
  /** Read a counter without changing it (0 when missing). */
  get(key: string): Promise<number>;
  /** Set a short-lived flag. Returns true if it was set now, false if it was already there. */
  flag(key: string, ttlSeconds: number): Promise<boolean>;
  /** Is a flag set? */
  has(key: string): Promise<boolean>;
  /** True when the counters are shared by every server instance (Redis), false for memory. */
  readonly shared: boolean;
}

/** In-memory counters for dev and tests. Each server instance has its own, so it's not safe for paid mode in production. */
export class MemoryStore implements CounterStore {
  readonly shared = false;
  private counts = new Map<string, { n: number; until: number }>();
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

  async has(key: string): Promise<boolean> {
    return !!this.live(key);
  }

  /** Keep memory bounded: drop expired entries now and then. */
  private sweep() {
    if (this.counts.size < 5000) return;
    const now = this.now();
    for (const [k, v] of this.counts) if (v.until <= now) this.counts.delete(k);
  }
}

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

  async has(key: string): Promise<boolean> {
    const [r] = await this.pipeline([["EXISTS", key]]);
    return Number(r) > 0;
  }
}

/** Redis when its env vars are there, memory otherwise. */
export function storeFromEnv(env: Record<string, string | undefined> = process.env): CounterStore {
  const url = env.UPSTASH_REDIS_REST_URL ?? env.KV_REST_API_URL;
  const token = env.UPSTASH_REDIS_REST_TOKEN ?? env.KV_REST_API_TOKEN;
  if (url && token) return new RedisRestStore(url, token);
  return new MemoryStore();
}
