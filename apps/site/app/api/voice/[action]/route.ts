import { voiceRoutes } from "@agentico-ai/voice-sdk/next";
import { generateSpeech, generateText, transcribe } from "ai";
import { MAX_AUDIO_BYTES, checkWav } from "@/lib/guard/audio";
import type { PaidKind } from "@/lib/guard/limits";
import { abuse, gatewayReady, guard, newSessionCookie, passesBotCheck, whoFrom } from "@/lib/guard/server";

/**
 * The demo's "Best accuracy" mode: preset "private" (zero data retention, no training), planning
 * in Sydney. Anyone can use it, but only behind the limits in lib/guard: 10 commands a minute and
 * 50 a day per IP and per signed session, a small fixed budget of calls per command, a daily cap
 * on paid calls (VOICE_DEMO_DAILY_CALLS, default 0 = off), BotID before any paid call, WAV
 * recordings of 15 seconds at most, and no retries. Nothing a visitor says is stored or logged.
 */

const refusal = (status: number, code: string, error: string) =>
  new Response(JSON.stringify({ error, code }), { status, headers: { "content-type": "application/json", "cache-control": "no-store", "x-voice-demo-refusal": code } });

// Each paid call is tried once. A retry would be a second paid call the limits didn't see.
const once = {
  transcribe: ((o: Parameters<typeof transcribe>[0]) => transcribe({ ...o, maxRetries: 0 })) as typeof transcribe,
  generateSpeech: ((o: Parameters<typeof generateSpeech>[0]) => generateSpeech({ ...o, maxRetries: 0 })) as typeof generateSpeech,
  generateText: ((o: Parameters<typeof generateText>[0]) => generateText({ ...o, maxRetries: 0 })) as typeof generateText,
};

const routes = voiceRoutes({
  preset: "private",
  region: "au",
  keywords: ["Voice SDK", "Coastline", "Kanban", "Generate"],
  // The models are fixed here, never swapped by env vars.
  useEnv: false,
  // Anonymous on purpose: this is a public demo, and reserve() below holds the limits.
  auth: () => true,
  // Paid mode is only "set up" when there's a daily cap above 0, everything it needs, and a Gateway.
  configured: (request) => guard.enabled && gatewayReady(request),
  maxAudioBytes: MAX_AUDIO_BYTES,
  maxSpeakChars: 300,
  // About 4,000 tokens at most into the planner.
  maxJsonBytes: 16_000,
  maxOutputTokens: 600,
  timeoutMs: 10_000,
  ai: once,
  async reserve(kind, request) {
    const who = await whoFrom(request);
    if (!who.session) throw refusal(403, "session", "Best accuracy needs a fresh page load. It's back on Local mode for now.");
    if (!(await passesBotCheck())) {
      const count = await guard.countRefusal("bot");
      await abuse.record({ event: "refused", ip: who.ip, kind, code: "bot", count });
      throw refusal(403, "bot", "That looked automated, so Best accuracy is off for this visit. Local mode still works.");
    }
    const decision = await guard.admit(kind as PaidKind, { ip: who.ip, session: who.session });
    if (!decision.ok) {
      const count = await guard.countRefusal(decision.code);
      await abuse.record({ event: "refused", ip: who.ip, kind, code: decision.code, count });
      throw refusal(decision.status, decision.code, decision.message);
    }
    await abuse.record({ event: "paid-call", ip: who.ip, kind, count: decision.paid });
  },
  // Error codes and class names only, never content.
  onError: (code, { name }) => console.error(JSON.stringify({ demo: "voice", error: code, name })),
});

type Ctx = { params: Promise<{ action: string }> };

/** /status also hands out the signed session cookie the paid calls need. */
export async function GET(request: Request, ctx: Ctx): Promise<Response> {
  const res = await routes.GET(request, ctx);
  if ((await whoFrom(request)).session) return res;
  const out = new Response(res.body, res);
  out.headers.append("set-cookie", (await newSessionCookie()).header);
  return out;
}

export async function POST(request: Request, ctx: Ctx): Promise<Response> {
  const { action } = await ctx.params;
  if (action !== "transcribe" || !guard.enabled) return routes.POST(request, ctx);
  // Only uncompressed WAV, so its length is known before the paid call.
  if (!(request.headers.get("content-type") ?? "").startsWith("audio/wav")) return refusal(415, "audio", "Send a WAV recording.");
  const bytes = await readUpTo(request, MAX_AUDIO_BYTES);
  if (!bytes) return refusal(413, "too-big", "Keep it under 15 seconds.");
  const wav = checkWav(bytes);
  if (!wav.ok) return refusal(wav.error.startsWith("Keep") ? 413 : 415, "audio", wav.error);
  const copy = new Request(request.url, { method: "POST", headers: request.headers, body: bytes as Uint8Array<ArrayBuffer> });
  return routes.POST(copy, ctx);
}

/** The body, or undefined once it goes past max bytes (it stops reading there). */
async function readUpTo(request: Request, max: number): Promise<Uint8Array | undefined> {
  if (Number(request.headers.get("content-length") ?? "0") > max) return undefined;
  if (!request.body) return new Uint8Array(0);
  const reader = request.body.getReader();
  const parts: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > max) {
      await reader.cancel().catch(() => undefined);
      return undefined;
    }
    parts.push(value);
  }
  const out = new Uint8Array(total);
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.byteLength;
  }
  return out;
}
