import { AbuseLog, hashIp, ipFrom } from "./abuse";
import { DemoGuard, dailyCallsFromEnv } from "./limits";
import { storeFromEnv } from "./store";

/** One guard per server instance, built from env vars. Server only. */

const env = process.env;
const store = storeFromEnv(env);
export const guard = new DemoGuard({
  store,
  limits: { dailyCalls: dailyCallsFromEnv(env) },
  // Memory counters reset per instance, so production only takes paid calls with Redis or KV.
  requireSharedStore: env.NODE_ENV === "production",
});
export const abuse = new AbuseLog({ store, webhookUrl: env.SLACK_ABUSE_WEBHOOK_URL || undefined });

// Without a configured salt, a random one per instance: hashes still can't be turned back into IPs.
const salt = env.VOICE_DEMO_HASH_SALT || crypto.randomUUID();

export async function whoFrom(request: Request) {
  const session = request.headers.get("x-demo-session") ?? undefined;
  return { ip: await hashIp(ipFrom(request), salt), session: session && /^[a-z0-9-]{8,64}$/i.test(session) ? session : undefined };
}

/** Bot protection with Vercel BotID. Inert unless VOICE_DEMO_BOTID=1. */
export async function isBot(): Promise<boolean> {
  if (env.VOICE_DEMO_BOTID !== "1") return false;
  const { checkBotId } = await import("botid/server");
  const verdict = await checkBotId();
  return verdict.isBot;
}

/** Can the server make Gateway calls at all? Same check voiceRoutes uses by default. */
export function gatewayReady(request?: Request): boolean {
  return !!(env.AI_GATEWAY_API_KEY || env.VERCEL_OIDC_TOKEN || env.VERCEL || request?.headers.get("x-vercel-oidc-token"));
}
