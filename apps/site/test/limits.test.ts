import { describe, expect, it } from "vitest";
import { AbuseLog, hashIp, safeEvent } from "../lib/guard/abuse";
import { DemoGuard, FALLBACK_CODES, dailyCallsFromEnv } from "../lib/guard/limits";
import { MemoryStore, RedisRestStore, storeFromEnv } from "../lib/guard/store";

function setup(limits: Partial<ConstructorParameters<typeof DemoGuard>[0]["limits"]> = {}, start = Date.UTC(2026, 11, 30, 1, 0, 0)) {
  let now = start;
  const clock = { now: () => now, advance: (ms: number) => (now += ms) };
  const store = new MemoryStore(clock.now);
  const guard = new DemoGuard({ store, now: clock.now, limits: { dailyCalls: 1000, ...limits } });
  return { guard, store, clock };
}

const alice = { ip: "aaaa", session: "session-alice" };

describe("daily cap env", () => {
  it("defaults to 0, meaning paid mode is off", () => {
    expect(dailyCallsFromEnv({})).toBe(0);
    expect(dailyCallsFromEnv({ VOICE_DEMO_DAILY_CALLS: "" })).toBe(0);
    expect(dailyCallsFromEnv({ VOICE_DEMO_DAILY_CALLS: "lots" })).toBe(0);
    expect(dailyCallsFromEnv({ VOICE_DEMO_DAILY_CALLS: "-5" })).toBe(0);
    expect(dailyCallsFromEnv({ VOICE_DEMO_DAILY_CALLS: "600" })).toBe(600);
  });

  it("refuses everything with code off when the cap is 0", async () => {
    const { guard } = setup({ dailyCalls: 0 });
    expect(guard.enabled).toBe(false);
    const d = await guard.admit("plan", alice);
    expect(d).toMatchObject({ ok: false, code: "off", status: 402 });
    expect(FALLBACK_CODES).toContain("off");
  });

  it("refuses in production without a shared store", async () => {
    const guard = new DemoGuard({ store: new MemoryStore(), limits: { dailyCalls: 100 }, requireSharedStore: true });
    expect(guard.enabled).toBe(false);
    expect(await guard.admit("plan", alice)).toMatchObject({ ok: false, code: "off" });
  });
});

describe("rate limits", () => {
  it("allows 10 commands a minute, then refuses the 11th, and allows again next minute", async () => {
    const { guard, clock } = setup({ groupSeconds: 0 });
    for (let i = 0; i < 10; i++) {
      expect(await guard.admit("plan", alice)).toMatchObject({ ok: true, newCommand: true });
      clock.advance(1000);
    }
    expect(await guard.admit("plan", alice)).toMatchObject({ ok: false, code: "rate-minute", status: 429 });
    clock.advance(60_000);
    expect(await guard.admit("plan", alice)).toMatchObject({ ok: true });
  });

  it("allows 50 commands a day, then refuses with a code that falls back to Local", async () => {
    const { guard, clock } = setup({ groupSeconds: 0 });
    for (let i = 0; i < 50; i++) {
      expect((await guard.admit("transcribe", alice)).ok).toBe(true);
      clock.advance(61_000); // stay under the minute limit
    }
    const d = await guard.admit("transcribe", alice);
    expect(d).toMatchObject({ ok: false, code: "rate-day" });
    expect(FALLBACK_CODES).toContain("rate-day");
  });

  it("limits per IP even when the session id changes every time", async () => {
    const { guard, clock } = setup({ groupSeconds: 0 });
    for (let i = 0; i < 10; i++) {
      expect((await guard.admit("plan", { ip: "bbbb", session: `fresh-session-${i}` })).ok).toBe(true);
      clock.advance(100);
    }
    expect(await guard.admit("plan", { ip: "bbbb", session: "fresh-session-x" })).toMatchObject({ ok: false, code: "rate-minute" });
  });

  it("limits per session across IPs", async () => {
    const { guard, clock } = setup({ groupSeconds: 0 });
    for (let i = 0; i < 10; i++) {
      expect((await guard.admit("plan", { ip: `ip-${i}`, session: "shared-session" })).ok).toBe(true);
      clock.advance(100);
    }
    expect(await guard.admit("plan", { ip: "ip-new", session: "shared-session" })).toMatchObject({ ok: false, code: "rate-minute" });
  });

  it("keeps visitors apart", async () => {
    const { guard } = setup({ groupSeconds: 0, commandsPerMinute: 1 });
    expect((await guard.admit("plan", alice)).ok).toBe(true);
    expect((await guard.admit("plan", alice)).ok).toBe(false);
    expect((await guard.admit("plan", { ip: "cccc", session: "session-carol" })).ok).toBe(true);
  });

  it("counts a transcribe and the plans right after it as one command", async () => {
    const { guard, clock } = setup({ commandsPerMinute: 1 });
    expect(await guard.admit("transcribe", alice)).toMatchObject({ ok: true, newCommand: true });
    clock.advance(1500);
    expect(await guard.admit("plan", alice)).toMatchObject({ ok: true, newCommand: false });
    expect(await guard.admit("speak", alice)).toMatchObject({ ok: true, newCommand: false });
    clock.advance(9000); // the group has closed, so this is a second command
    expect(await guard.admit("plan", alice)).toMatchObject({ ok: false, code: "rate-minute" });
  });

  it("a refused command doesn't open a group that later calls could hide in", async () => {
    const { guard, clock } = setup({ commandsPerMinute: 1, groupSeconds: 8 });
    expect((await guard.admit("plan", alice)).ok).toBe(true);
    clock.advance(9000);
    expect(await guard.admit("plan", alice)).toMatchObject({ ok: false, code: "rate-minute" });
    clock.advance(1000);
    expect(await guard.admit("plan", alice)).toMatchObject({ ok: false, code: "rate-minute" });
  });

  it("caps raw calls a minute, so grouping can't be used for free calls", async () => {
    const { guard } = setup({ callsPerMinute: 30, groupSeconds: 60 });
    let ok = 0;
    for (let i = 0; i < 40; i++) if ((await guard.admit("plan", alice)).ok) ok++;
    expect(ok).toBe(30);
    expect(await guard.admit("speak", alice)).toMatchObject({ ok: false, code: "rate-calls" });
  });
});

describe("daily spend cap", () => {
  it("counts every paid call across visitors and stops at VOICE_DEMO_DAILY_CALLS", async () => {
    const { guard } = setup({ dailyCalls: 3, groupSeconds: 0 });
    expect((await guard.admit("plan", { ip: "1", session: "session-one" })).ok).toBe(true);
    expect((await guard.admit("transcribe", { ip: "2", session: "session-two" })).ok).toBe(true);
    expect((await guard.admit("speak", { ip: "3", session: "session-three" })).ok).toBe(true);
    expect(await guard.paidToday()).toBe(3);
    const d = await guard.admit("plan", { ip: "4", session: "session-four" });
    expect(d).toMatchObject({ ok: false, code: "cap", status: 402 });
    expect(FALLBACK_CODES).toContain("cap");
  });

  it("starts again the next day (UTC)", async () => {
    const { guard, clock } = setup({ dailyCalls: 1, groupSeconds: 0 });
    expect((await guard.admit("plan", alice)).ok).toBe(true);
    expect((await guard.admit("plan", { ip: "x", session: "session-xxx" })).ok).toBe(false);
    clock.advance(24 * 3600 * 1000);
    expect((await guard.admit("plan", { ip: "x", session: "session-xxx" })).ok).toBe(true);
  });
});

describe("stores", () => {
  it("memory flags expire", async () => {
    let now = 0;
    const s = new MemoryStore(() => now);
    expect(await s.flag("f", 5)).toBe(true);
    expect(await s.flag("f", 5)).toBe(false);
    expect(await s.has("f")).toBe(true);
    now += 6000;
    expect(await s.has("f")).toBe(false);
  });

  it("uses Redis REST when Upstash or KV env vars are set, else memory", () => {
    expect(storeFromEnv({}).shared).toBe(false);
    expect(storeFromEnv({ KV_REST_API_URL: "https://kv.example", KV_REST_API_TOKEN: "t" })).toBeInstanceOf(RedisRestStore);
    expect(storeFromEnv({ UPSTASH_REDIS_REST_URL: "https://u.example", UPSTASH_REDIS_REST_TOKEN: "t" }).shared).toBe(true);
  });

  it("sends INCR and EXPIRE NX in one pipeline", async () => {
    const calls: { url: string; body: unknown; auth: string | null }[] = [];
    const fake = (async (url: string, init: RequestInit) => {
      calls.push({ url, body: JSON.parse(String(init.body)), auth: new Headers(init.headers).get("authorization") });
      return new Response(JSON.stringify([{ result: 4 }, { result: 1 }]));
    }) as unknown as typeof fetch;
    const s = new RedisRestStore("https://kv.example/", "tok", fake);
    expect(await s.incr("k", 60)).toBe(4);
    expect(calls[0]).toEqual({ url: "https://kv.example/pipeline", body: [["INCR", "k"], ["EXPIRE", "k", 60, "NX"]], auth: "Bearer tok" });
  });
});

describe("abuse log", () => {
  it("hashes IPs and never keeps the raw address", async () => {
    const h = await hashIp("203.0.113.9", "salt");
    expect(h).toMatch(/^[0-9a-f]{16}$/);
    expect(h).not.toContain("203");
    expect(await hashIp("203.0.113.9", "salt")).toBe(h);
    expect(await hashIp("203.0.113.9", "other")).not.toBe(h);
  });

  it("logs only counts and codes, and alerts Slack once an hour per IP and code", async () => {
    const lines: string[] = [];
    const posts: string[] = [];
    const log = new AbuseLog({
      store: new MemoryStore(),
      webhookUrl: "https://hooks.slack.example/x",
      log: (l) => lines.push(l),
      doFetch: (async (_u: string, init: RequestInit) => {
        posts.push(String(init.body));
        return new Response("ok");
      }) as unknown as typeof fetch,
    });
    const sneaky = { event: "refused", ip: "abcd", kind: "plan", code: "rate-minute", count: 3, transcript: "secret words", audio: "AAAA" } as never;
    await log.record(sneaky);
    await log.record(sneaky);
    expect(lines).toHaveLength(2);
    expect(lines[0]).not.toContain("secret");
    expect(JSON.parse(lines[0]!)).toEqual({ demo: "voice", event: "refused", ip: "abcd", kind: "plan", code: "rate-minute", count: 3 });
    expect(posts).toHaveLength(1);
    expect(posts[0]).not.toContain("secret");
    expect(safeEvent(sneaky)).not.toHaveProperty("transcript");
  });
});
