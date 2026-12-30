import { describe, expect, it } from "vitest";
import { AbuseLog, hashIp, safeEvent } from "../lib/guard/abuse";
import { checkWav } from "../lib/guard/audio";
import { DemoGuard, FALLBACK_CODES, dailyCallsFromEnv, type Limits, type PaidKind } from "../lib/guard/limits";
import { readSession, sessionCookie, signSession } from "../lib/guard/session";
import { ADMIT_LUA, MemoryStore, RedisRestStore, storeFromEnv } from "../lib/guard/store";

function setup(limits: Partial<Limits> = {}, start = Date.UTC(2026, 11, 30, 1, 0, 0)) {
  let now = start;
  const clock = { now: () => now, advance: (ms: number) => (now += ms) };
  const store = new MemoryStore(clock.now);
  const guard = new DemoGuard({ store, now: clock.now, limits: { dailyCalls: 1000, ...limits } });
  return { guard, store, clock };
}

const alice = { ip: "aaaa", session: "session-alice" };

/** Accepted calls of one kind, sent back to back for two minutes. */
async function flood(guard: DemoGuard, clock: { advance: (ms: number) => void }, kind: PaidKind, everyMs: number) {
  let ok = 0;
  for (let t = 0; t < 120_000; t += everyMs) {
    if ((await guard.admit(kind, alice)).ok) ok++;
    clock.advance(everyMs);
  }
  return ok;
}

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
    expect(await guard.admit("plan", alice)).toMatchObject({ ok: false, code: "off", status: 402 });
    expect(FALLBACK_CODES).toContain("off");
  });

  it("stays off when what production needs isn't there (Redis, BotID, a secret)", async () => {
    const guard = new DemoGuard({ store: new MemoryStore(), limits: { dailyCalls: 100 }, ready: () => false });
    expect(guard.enabled).toBe(false);
    expect(await guard.admit("plan", alice)).toMatchObject({ ok: false, code: "off" });
  });
});

describe("command limits", () => {
  it("allows 10 commands a minute, refuses the 11th, and allows again next minute", async () => {
    const { guard, clock } = setup();
    for (let i = 0; i < 10; i++) {
      expect(await guard.admit("transcribe", alice)).toMatchObject({ ok: true, newCommand: true });
      clock.advance(1000);
    }
    expect(await guard.admit("transcribe", alice)).toMatchObject({ ok: false, code: "rate-minute", status: 429 });
    clock.advance(60_000);
    expect((await guard.admit("transcribe", alice)).ok).toBe(true);
  });

  it("allows 50 commands a day, then refuses with a code that falls back to Local", async () => {
    const { guard, clock } = setup();
    for (let i = 0; i < 50; i++) {
      expect((await guard.admit("transcribe", alice)).ok).toBe(true);
      clock.advance(61_000);
    }
    expect(await guard.admit("transcribe", alice)).toMatchObject({ ok: false, code: "rate-day" });
    expect(FALLBACK_CODES).toContain("rate-day");
  });

  it("gives each command a fixed budget: 1 transcribe, 3 plans, 2 speech chunks", async () => {
    const { guard } = setup({ commandsPerMinute: 1 });
    expect(await guard.admit("transcribe", alice)).toMatchObject({ ok: true, newCommand: true });
    for (let i = 0; i < 3; i++) expect(await guard.admit("plan", alice)).toMatchObject({ ok: true, newCommand: false });
    for (let i = 0; i < 2; i++) expect(await guard.admit("speak", alice)).toMatchObject({ ok: true, newCommand: false });
    // Past the budget, each call is a new command, and this visitor has used this minute's one.
    expect(await guard.admit("plan", alice)).toMatchObject({ ok: false, code: "rate-minute" });
    expect(await guard.admit("speak", alice)).toMatchObject({ ok: false, code: "rate-minute" });
    expect(await guard.admit("transcribe", alice)).toMatchObject({ ok: false, code: "rate-minute" });
  });

  it("a command's budget closes after 20 seconds", async () => {
    const { guard, clock } = setup({ commandsPerMinute: 1 });
    expect((await guard.admit("plan", alice)).ok).toBe(true);
    clock.advance(21_000);
    expect(await guard.admit("plan", alice)).toMatchObject({ ok: false, code: "rate-minute" });
  });

  it("flooding any one kind of call gets at most a bounded number through", async () => {
    // Codex's test: one IP and session hammering /speak, /plan or /transcribe for 2 minutes.
    for (const kind of ["speak", "plan", "transcribe"] as const) {
      const { guard, clock } = setup();
      const ok = await flood(guard, clock, kind, 500);
      const perCommand = { transcribe: 1, plan: 3, speak: 2 }[kind];
      expect(ok).toBeLessThanOrEqual(2 * 10 * perCommand);
      expect(ok).toBeLessThanOrEqual(2 * 30);
    }
  });

  it("caps raw calls at 30 a minute, whatever the budgets", async () => {
    const { guard } = setup({ commandsPerMinute: 1000, callsPerMinute: 30 });
    let ok = 0;
    for (let i = 0; i < 40; i++) if ((await guard.admit("transcribe", alice)).ok) ok++;
    expect(ok).toBe(30);
    expect(await guard.admit("speak", alice)).toMatchObject({ ok: false, code: "rate-calls" });
  });

  it("limits per IP even when the session changes every time", async () => {
    const { guard, clock } = setup();
    for (let i = 0; i < 10; i++) {
      expect((await guard.admit("plan", { ip: "bbbb", session: `fresh-session-${i}` })).ok).toBe(true);
      clock.advance(100);
    }
    expect(await guard.admit("plan", { ip: "bbbb", session: "fresh-session-x" })).toMatchObject({ ok: false, code: "rate-minute" });
  });

  it("limits per session across IPs", async () => {
    const { guard, clock } = setup();
    for (let i = 0; i < 10; i++) {
      expect((await guard.admit("transcribe", { ip: `ip-${i}`, session: "shared-session" })).ok).toBe(true);
      clock.advance(100);
    }
    expect(await guard.admit("transcribe", { ip: "ip-new", session: "shared-session" })).toMatchObject({ ok: false, code: "rate-minute" });
  });

  it("keeps visitors apart", async () => {
    const { guard } = setup({ commandsPerMinute: 1 });
    expect((await guard.admit("transcribe", alice)).ok).toBe(true);
    expect((await guard.admit("transcribe", alice)).ok).toBe(false);
    expect((await guard.admit("transcribe", { ip: "cccc", session: "session-carol" })).ok).toBe(true);
  });
});

describe("daily spend cap", () => {
  it("counts every paid call across visitors and stops at VOICE_DEMO_DAILY_CALLS", async () => {
    const { guard } = setup({ dailyCalls: 3 });
    expect((await guard.admit("plan", { ip: "1", session: "session-one" })).ok).toBe(true);
    expect((await guard.admit("transcribe", { ip: "2", session: "session-two" })).ok).toBe(true);
    expect((await guard.admit("speak", { ip: "3", session: "session-three" })).ok).toBe(true);
    expect(await guard.paidToday()).toBe(3);
    expect(await guard.admit("plan", { ip: "4", session: "session-four" })).toMatchObject({ ok: false, code: "cap", status: 402 });
    expect(FALLBACK_CODES).toContain("cap");
  });

  it("follow-up calls inside a command count against the cap too", async () => {
    const { guard } = setup({ dailyCalls: 2 });
    expect((await guard.admit("transcribe", alice)).ok).toBe(true);
    expect((await guard.admit("plan", alice)).ok).toBe(true);
    expect(await guard.admit("plan", alice)).toMatchObject({ ok: false, code: "cap" });
  });

  it("starts again the next day (UTC)", async () => {
    const { guard, clock } = setup({ dailyCalls: 1 });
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
    now += 6000;
    expect(await s.flag("f", 5)).toBe(true);
  });

  it("uses Redis REST when Upstash or KV env vars are set, else memory", () => {
    expect(storeFromEnv({}).shared).toBe(false);
    expect(storeFromEnv({ KV_REST_API_URL: "https://kv.example", KV_REST_API_TOKEN: "t" })).toBeInstanceOf(RedisRestStore);
    expect(storeFromEnv({ UPSTASH_REDIS_REST_URL: "https://u.example", UPSTASH_REDIS_REST_TOKEN: "t" }).shared).toBe(true);
  });

  it("admits in one Redis round trip with one EVAL of the admission script", async () => {
    const calls: unknown[] = [];
    const fake = (async (_url: string, init: RequestInit) => {
      calls.push(JSON.parse(String(init.body)));
      return new Response(JSON.stringify([{ result: [1, 0, 7] }]));
    }) as unknown as typeof fetch;
    const guard = new DemoGuard({ store: new RedisRestStore("https://kv.example", "tok", fake), limits: { dailyCalls: 600 } });
    expect(await guard.admit("plan", alice)).toEqual({ ok: true, newCommand: true, paid: 7 });
    expect(calls).toHaveLength(1);
    const [cmd] = calls[0] as unknown[][];
    expect(cmd![0]).toBe("EVAL");
    expect(cmd![1]).toBe(ADMIT_LUA);
    expect(cmd![2]).toBe(8);
    // Every key shares one hash tag, so the script works on clustered Redis too.
    expect((cmd!.slice(3, 11) as string[]).every((k) => k.startsWith("{vd}:"))).toBe(true);
    expect(cmd!.slice(11)).toEqual(["plan", "30", "10", "50", "600", "20", "1", "3", "2"]);
  });

  it("reads a refusal from the script", async () => {
    const fake = (async () => new Response(JSON.stringify([{ result: [0, "rate-minute"] }]))) as unknown as typeof fetch;
    const guard = new DemoGuard({ store: new RedisRestStore("https://kv.example", "tok", fake), limits: { dailyCalls: 600 } });
    expect(await guard.admit("plan", alice)).toMatchObject({ ok: false, code: "rate-minute", status: 429 });
  });
});

describe("signed sessions", () => {
  const req = (cookie?: string) => new Request("https://voicesdk.dev/api/voice/plan", { headers: cookie ? { cookie } : {} });

  it("accepts the cookie it issued and nothing else", async () => {
    const { id, header } = await sessionCookie("a-long-test-secret-value", true);
    const value = header.split(";")[0]!;
    expect(header).toContain("HttpOnly");
    expect(header).toContain("Secure");
    expect(await readSession(req(value), "a-long-test-secret-value")).toBe(id);
    expect(await readSession(req(value), "another-secret-value!!")).toBeUndefined();
    expect(await readSession(req(`vd_session=${id}.0000`), "a-long-test-secret-value")).toBeUndefined();
    expect(await readSession(req(), "a-long-test-secret-value")).toBeUndefined();
    const forged = await signSession("not-a-uuid", "a-long-test-secret-value");
    expect(await readSession(req(`vd_session=${encodeURIComponent(forged)}`), "a-long-test-secret-value")).toBeUndefined();
  });
});

describe("audio", () => {
  function wav(seconds: number, rate = 16_000, format = 1) {
    const data = Math.round(seconds * rate * 2);
    const b = new Uint8Array(44 + data);
    const v = new DataView(b.buffer);
    const put = (at: number, s: string) => [...s].forEach((c, i) => (b[at + i] = c.charCodeAt(0)));
    put(0, "RIFF");
    v.setUint32(4, 36 + data, true);
    put(8, "WAVE");
    put(12, "fmt ");
    v.setUint32(16, 16, true);
    v.setUint16(20, format, true);
    v.setUint16(22, 1, true);
    v.setUint32(24, rate, true);
    v.setUint32(28, rate * 2, true);
    v.setUint16(32, 2, true);
    v.setUint16(34, 16, true);
    put(36, "data");
    v.setUint32(40, data, true);
    return b;
  }

  it("reads the length of a PCM WAV and refuses over 15 seconds", () => {
    expect(checkWav(wav(3))).toMatchObject({ ok: true, seconds: 3 });
    expect(checkWav(wav(14.9))).toMatchObject({ ok: true });
    expect(checkWav(wav(16))).toMatchObject({ ok: false, error: "Keep it under 15 seconds." });
    expect(checkWav(wav(5, 8000))).toMatchObject({ ok: true, seconds: 5 });
  });

  it("refuses compressed or made-up audio", () => {
    expect(checkWav(wav(3, 16_000, 85)).ok).toBe(false);
    expect(checkWav(new TextEncoder().encode("OggS not a wav file at all, padded out to length....")).ok).toBe(false);
    expect(checkWav(new Uint8Array(10)).ok).toBe(false);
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

  it("logs only counts and codes, and sends Slack counts only, once an hour per code", async () => {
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
    const sneaky = { event: "refused", ip: "abcd1234", kind: "plan", code: "rate-minute", count: 3, transcript: "secret words", audio: "AAAA" } as never;
    await log.record(sneaky);
    await log.record(sneaky);
    expect(lines).toHaveLength(2);
    expect(lines[0]).not.toContain("secret");
    expect(JSON.parse(lines[0]!)).toEqual({ demo: "voice", event: "refused", ip: "abcd1234", kind: "plan", code: "rate-minute", count: 3 });
    expect(posts).toHaveLength(1);
    expect(posts[0]).not.toContain("secret");
    expect(posts[0]).not.toContain("abcd1234");
    expect(safeEvent(sneaky)).not.toHaveProperty("transcript");
  });
});
