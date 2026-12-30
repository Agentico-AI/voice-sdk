import type { CounterStore } from "./store";

/**
 * The abuse log: counts and refusals by hashed IP. It never holds audio, transcripts, page text,
 * the raw IP or anything else a visitor said or typed.
 */

export async function hashIp(ip: string, salt: string): Promise<string> {
  const data = new TextEncoder().encode(`${salt}:${ip}`);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(digest).slice(0, 8), (b) => b.toString(16).padStart(2, "0")).join("");
}

/** The caller's IP from the proxy headers Vercel sets. */
export function ipFrom(request: Request): string {
  const h = request.headers;
  return h.get("x-real-ip") ?? h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
}

export interface AbuseEvent {
  event: "paid-call" | "refused";
  ip: string;
  kind: string;
  code?: string;
  /** How many of these today, from the counter store. */
  count?: number;
}

/** Only these fields are ever logged or sent, whatever else a caller passes in. */
export function safeEvent(e: AbuseEvent): AbuseEvent {
  const out: AbuseEvent = { event: e.event, ip: String(e.ip).slice(0, 32), kind: String(e.kind).slice(0, 20) };
  if (e.code) out.code = String(e.code).slice(0, 20);
  if (typeof e.count === "number") out.count = e.count;
  return out;
}

export interface AbuseLogOptions {
  store: CounterStore;
  webhookUrl?: string;
  log?: (line: string) => void;
  doFetch?: typeof fetch;
}

export class AbuseLog {
  constructor(private o: AbuseLogOptions) {}

  async record(e: AbuseEvent): Promise<void> {
    const safe = safeEvent(e);
    (this.o.log ?? console.info)(JSON.stringify({ demo: "voice", ...safe }));
    if (safe.event !== "refused" || !this.o.webhookUrl) return;
    // One Slack alert per hashed IP and refusal type an hour, so a flood can't flood Slack too.
    const fresh = await this.o.store.flag(`vd:alert:${safe.ip}:${safe.code}`, 3600).catch(() => false);
    if (!fresh) return;
    const text = `Voice SDK demo refused a call: ${safe.code} (${safe.kind}) from IP hash ${safe.ip}${safe.count ? `, ${safe.count} of these today` : ""}.`;
    await (this.o.doFetch ?? fetch)(this.o.webhookUrl, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text }), signal: AbortSignal.timeout(3000) }).catch(() => undefined);
  }
}
