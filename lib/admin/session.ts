/**
 * Admin panel session: a signed, HttpOnly cookie issued by POST /api/admin/login after the panel
 * password matches. Checked in proxy.ts before any /admin page is served, so the panel cannot be
 * opened from the product (demo roles, Supabase profiles) at all.
 *
 * Token: `v1.<expires unix s>.<nonce>.<HMAC-SHA256>`. The key is derived from ADMIN_SESSION_SECRET
 * and the password hash, so changing the password (or the secret) signs every session out.
 * No env → no sessions (fails closed). Web Crypto only: runs in proxy and route handlers alike.
 */
export const ADMIN_SESSION_TTL_S = 8 * 60 * 60;

/** `__Host-` pins the cookie to this exact host over HTTPS (no Domain, Path=/, Secure) */
export const adminCookieName = (secure: boolean) => (secure ? "__Host-eventus-admin" : "eventus-admin");

const enc = new TextEncoder();

function b64url(bytes: Uint8Array): string {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function config() {
  const secret = process.env.ADMIN_SESSION_SECRET ?? "";
  const hash = process.env.ADMIN_PANEL_PASSWORD_HASH ?? "";
  return secret.length >= 32 && hash ? { secret, hash } : null;
}

export const adminPanelConfigured = () => config() !== null;

async function hmac(data: string): Promise<string | null> {
  const c = config();
  if (!c) return null;
  const keyBytes = await crypto.subtle.digest("SHA-256", enc.encode(`${c.secret}|${c.hash}`));
  const key = await crypto.subtle.importKey("raw", keyBytes, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return b64url(new Uint8Array(await crypto.subtle.sign("HMAC", key, enc.encode(data))));
}

function sameString(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export async function createAdminSession(now = Date.now()): Promise<string | null> {
  const exp = Math.floor(now / 1000) + ADMIN_SESSION_TTL_S;
  const nonce = b64url(crypto.getRandomValues(new Uint8Array(16)));
  const body = `v1.${exp}.${nonce}`;
  const sig = await hmac(body);
  return sig ? `${body}.${sig}` : null;
}

export async function verifyAdminSession(token: string | undefined, now = Date.now()): Promise<boolean> {
  if (!token || token.length > 200) return false;
  const parts = token.split(".");
  if (parts.length !== 4 || parts[0] !== "v1") return false;
  const exp = Number(parts[1]);
  if (!Number.isInteger(exp) || exp * 1000 <= now) return false;
  const sig = await hmac(parts.slice(0, 3).join("."));
  return !!sig && sameString(sig, parts[3]);
}
