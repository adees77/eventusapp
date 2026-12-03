import "server-only";
import { cookies } from "next/headers";
import { adminCookieName, verifyAdminSession } from "./session";

/**
 * Server side of the admin panel's real data: the panel has no Supabase session, so it calls
 * SECURITY DEFINER functions (`admin_panel_*`, migrations …_admin_panel_*.sql) with the publishable
 * key and the server-only secret ADMIN_DB_SECRET. Only the secret's SHA-256 lives in the database.
 */

export const adminJson = (body: unknown, status = 200) => Response.json(body, { status, headers: { "cache-control": "no-store" } });

/** The request carries a valid panel session cookie */
export async function hasAdminSession(req: Request): Promise<boolean> {
  const secure = new URL(req.url).protocol === "https:";
  const store = await cookies();
  return verifyAdminSession(store.get(adminCookieName(secure))?.value);
}

/** A write from the panel's own page (blocks cross-site form posts on top of the SameSite cookie) */
export function sameOrigin(req: Request): boolean {
  const origin = req.headers.get("origin");
  if (!origin) return false;
  try {
    return new URL(origin).host === new URL(req.url).host || new URL(origin).host === req.headers.get("host");
  } catch {
    return false;
  }
}

export type AdminRpcResult<T> = { ok: true; data: T } | { ok: false; status: 502 | 503 };

/** Calls `public.<fn>` with the panel secret added as `p_secret` */
export async function adminRpc<T>(fn: string, args: Record<string, unknown> = {}): Promise<AdminRpcResult<T>> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  const secret = process.env.ADMIN_DB_SECRET;
  if (!url || !key || !secret) return { ok: false, status: 503 };
  const res = await fetch(`${url}/rest/v1/rpc/${fn}`, {
    method: "POST",
    headers: { apikey: key, authorization: `Bearer ${key}`, "content-type": "application/json" },
    body: JSON.stringify({ ...args, p_secret: secret }),
    cache: "no-store",
  });
  if (!res.ok) return { ok: false, status: 502 };
  return { ok: true, data: (await res.json()) as T };
}
