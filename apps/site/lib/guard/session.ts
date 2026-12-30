/**
 * A signed session cookie the server hands out, so the per-session limits don't depend on
 * anything the browser makes up. The cookie holds a random id and an HMAC of it, nothing else.
 */

export const SESSION_COOKIE = "vd_session";
const enc = new TextEncoder();

async function hmac(secret: string, text: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", enc.encode(`session:${secret}`), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", key, enc.encode(text)));
  return Array.from(sig.slice(0, 16), (b) => b.toString(16).padStart(2, "0")).join("");
}

export async function signSession(id: string, secret: string): Promise<string> {
  return `${id}.${await hmac(secret, id)}`;
}

/** The session id, if the cookie is there and its signature checks out. */
export async function readSession(request: Request, secret: string): Promise<string | undefined> {
  const raw = request.headers
    .get("cookie")
    ?.split(/;\s*/)
    .find((c) => c.startsWith(`${SESSION_COOKIE}=`))
    ?.slice(SESSION_COOKIE.length + 1);
  if (!raw) return undefined;
  const [id, sig] = decodeURIComponent(raw).split(".");
  if (!id || !sig || !/^[a-f0-9-]{36}$/.test(id)) return undefined;
  const want = await hmac(secret, id);
  // Compare in constant time.
  if (want.length !== sig.length) return undefined;
  let diff = 0;
  for (let i = 0; i < want.length; i++) diff |= want.charCodeAt(i) ^ sig.charCodeAt(i);
  return diff === 0 ? id : undefined;
}

export async function sessionCookie(secret: string, secure: boolean): Promise<{ id: string; header: string }> {
  const id = crypto.randomUUID();
  const value = encodeURIComponent(await signSession(id, secret));
  return { id, header: `${SESSION_COOKIE}=${value}; Path=/api/voice; HttpOnly; SameSite=Strict; Max-Age=86400${secure ? "; Secure" : ""}` };
}
