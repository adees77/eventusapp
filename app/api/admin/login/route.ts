import { verifyAdminPassword } from "@/lib/admin/password";
import { ADMIN_SESSION_TTL_S, adminCookieName, adminPanelConfigured, createAdminSession } from "@/lib/admin/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * POST /api/admin/login {password} — the only way into the admin panel (admin.eventusai.app).
 * Password: scrypt hash in ADMIN_PANEL_PASSWORD_HASH (no fallback: without env nobody gets in).
 * On success: HttpOnly, Secure, SameSite=Strict session cookie (lib/admin/session.ts), checked by proxy.ts.
 * Guards: same-origin only, slow answers, lockout per IP and per server instance after repeated failures.
 */
const WINDOW_MS = 15 * 60 * 1000;
const MAX_PER_IP = 5;
const MAX_PER_INSTANCE = 30;
const failures = new Map<string, number[]>();

const recent = (key: string, now: number) => (failures.get(key) ?? []).filter((t) => now - t < WINDOW_MS);
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

function clientIp(req: Request): string {
  return req.headers.get("x-real-ip") ?? req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
}

function sameOrigin(req: Request): boolean {
  const origin = req.headers.get("origin");
  if (!origin) return false;
  try {
    return new URL(origin).host === new URL(req.url).host || new URL(origin).host === req.headers.get("host");
  } catch {
    return false;
  }
}

const deny = (status: number) => Response.json({ ok: false }, { status, headers: { "cache-control": "no-store" } });

export async function POST(req: Request) {
  if (!sameOrigin(req)) return deny(403);
  if (!adminPanelConfigured()) {
    await pause(800);
    return deny(401);
  }

  const now = Date.now();
  const ip = clientIp(req);
  if (recent(ip, now).length >= MAX_PER_IP || recent("*", now).length >= MAX_PER_INSTANCE) {
    await pause(800);
    return deny(429);
  }

  let password = "";
  try {
    password = String(((await req.json()) as { password?: unknown }).password ?? "");
  } catch {
    return deny(400);
  }

  const ok = password.length > 0 && password.length <= 256 && (await verifyAdminPassword(password, process.env.ADMIN_PANEL_PASSWORD_HASH));
  if (!ok) {
    for (const key of [ip, "*"]) failures.set(key, [...recent(key, now), now]);
    await pause(800 + Math.floor(Math.random() * 400));
    return deny(401);
  }

  failures.delete(ip);
  const token = await createAdminSession(now);
  if (!token) return deny(401);
  const secure = new URL(req.url).protocol === "https:";
  const cookie = [
    `${adminCookieName(secure)}=${token}`,
    "Path=/",
    `Max-Age=${ADMIN_SESSION_TTL_S}`,
    "HttpOnly",
    "SameSite=Strict",
    ...(secure ? ["Secure"] : []),
  ].join("; ");
  return Response.json({ ok: true }, { headers: { "set-cookie": cookie, "cache-control": "no-store" } });
}
