import { voiceRoutes } from "@agentico-ai/voice-sdk/next";
import { abuse, gatewayReady, guard, isBot, whoFrom } from "@/lib/guard/server";
import type { PaidKind } from "@/lib/guard/limits";

/**
 * The demo's "Best accuracy" mode: preset "private" (zero data retention, no training), planning
 * in Sydney. Anyone can use it, but only behind the limits in lib/guard: 10 commands a minute and
 * 50 a day per IP and per session, a daily cap on paid calls (VOICE_DEMO_DAILY_CALLS, default 0
 * = off), BotID before any paid call, and short audio. Nothing a visitor says is stored or logged.
 */

const refusal = (status: number, code: string, error: string) =>
  new Response(JSON.stringify({ error, code }), { status, headers: { "content-type": "application/json", "cache-control": "no-store", "x-voice-demo-refusal": code } });

export const { GET, POST } = voiceRoutes({
  preset: "private",
  region: "au",
  keywords: ["Voice SDK", "Coastline", "Kanban", "Generate"],
  // Anonymous on purpose: this is a public demo, and reserve() below holds the limits.
  auth: () => true,
  // Paid mode is only "set up" when there's a daily cap above 0 and a Gateway to call.
  configured: (request) => guard.enabled && gatewayReady(request),
  // 15 seconds of 16 kHz mono WAV (what the browser sends) is about 470 KB.
  maxAudioBytes: 512 * 1024,
  maxSpeakChars: 300,
  maxOutputTokens: 600,
  timeoutMs: 10_000,
  async reserve(kind, request) {
    const who = await whoFrom(request);
    if (await isBot()) {
      const count = await guard.countRefusal("bot");
      await abuse.record({ event: "refused", ip: who.ip, kind, code: "bot", count });
      throw refusal(403, "bot", "That looked automated, so Best accuracy is off for this visit. Local mode still works.");
    }
    const decision = await guard.admit(kind as PaidKind, who);
    if (!decision.ok) {
      const count = await guard.countRefusal(decision.code);
      await abuse.record({ event: "refused", ip: who.ip, kind, code: decision.code, count });
      throw refusal(decision.status, decision.code, decision.message);
    }
    await abuse.record({ event: "paid-call", ip: who.ip, kind, count: await guard.paidToday() });
  },
  // Error codes and class names only, never content.
  onError: (code, { name }) => console.error(JSON.stringify({ demo: "voice", error: code, name })),
});
