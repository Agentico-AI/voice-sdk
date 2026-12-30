import { AbuseLog, hashIp, ipFrom } from "./abuse";
import { DemoGuard, dailyCallsFromEnv } from "./limits";
import { readSession, sessionCookie } from "./session";
import { storeFromEnv } from "./store";

/** One guard per server instance, built from env vars. Server only. */

const env = process.env;
const production = env.NODE_ENV === "production";
const store = storeFromEnv(env);
const secret = env.VOICE_DEMO_HASH_SALT ?? "";

/**
 * What paid mode needs beyond a daily cap above 0. In production: shared counters (Redis or
 * KV), BotID switched on, and a secret for hashing IPs and signing sessions. Without any of
 * them it stays off. In dev, memory counters and no BotID are fine.
 */
export function paidReady(): boolean {
  if (!production) return true;
  return store.shared && botIdOn() && secret.length >= 16;
}

export const guard = new DemoGuard({ store, limits: { dailyCalls: dailyCallsFromEnv(env) }, ready: paidReady });
export const abuse = new AbuseLog({ store, webhookUrl: env.SLACK_ABUSE_WEBHOOK_URL || undefined });

// Dev only: a fixed placeholder so local sessions survive a restart. Production refuses without a real one.
const signingSecret = () => secret || "dev-only-not-a-secret";

export async function whoFrom(request: Request): Promise<{ ip: string; session?: string }> {
  return { ip: await hashIp(ipFrom(request), signingSecret()), session: await readSession(request, signingSecret()) };
}

/** A fresh signed session cookie, for /status to hand out when the browser has none. */
export function newSessionCookie() {
  return sessionCookie(signingSecret(), production);
}

export function botIdOn(): boolean {
  return env.VOICE_DEMO_BOTID === "1" && env.NEXT_PUBLIC_VOICE_DEMO_BOTID === "1";
}

/**
 * Vercel BotID. Fails closed: in production a call only goes through when BotID is on and says
 * it's a person. In dev, with BotID off, calls go through.
 */
export async function passesBotCheck(): Promise<boolean> {
  if (!botIdOn()) return !production;
  try {
    const { checkBotId } = await import("botid/server");
    const verdict = await checkBotId();
    return !verdict.isBot;
  } catch {
    return false;
  }
}

/** Can the server make Gateway calls at all? Same check voiceRoutes uses by default. */
export function gatewayReady(request?: Request): boolean {
  return !!(env.AI_GATEWAY_API_KEY || env.VERCEL_OIDC_TOKEN || env.VERCEL || request?.headers.get("x-vercel-oidc-token"));
}
