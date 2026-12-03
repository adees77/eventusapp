import { cookies } from "next/headers";
import { adminCookieName, verifyAdminSession } from "@/lib/admin/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/admin/users — real sign-ups (Supabase profiles) for the admin panel. Needs the panel session
 * cookie; the database answers only with the server secret ADMIN_DB_SECRET
 * (function admin_panel_profiles, migration …_admin_panel_profiles.sql).
 */
type ProfileRow = {
  id: string;
  role: "client" | "vendor" | "admin";
  name: string | null;
  phone: string | null;
  avatar: string | null;
  email: string | null;
  auth_provider: "google" | "email" | "demo" | null;
  city: string | null;
  needs_onboarding: boolean | null;
  onboarded_at: string | null;
  blocked: boolean | null;
  created_at: string | null;
};

const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { "cache-control": "no-store" } });

export async function GET(req: Request) {
  const secure = new URL(req.url).protocol === "https:";
  const store = await cookies();
  if (!(await verifyAdminSession(store.get(adminCookieName(secure))?.value))) return json({ error: "unauthorized" }, 401);

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  const secret = process.env.ADMIN_DB_SECRET;
  if (!url || !key || !secret) return json({ error: "not_configured" }, 503);

  const res = await fetch(`${url}/rest/v1/rpc/admin_panel_profiles`, {
    method: "POST",
    headers: { apikey: key, authorization: `Bearer ${key}`, "content-type": "application/json" },
    body: JSON.stringify({ p_secret: secret }),
    cache: "no-store",
  });
  if (!res.ok) return json({ error: "upstream" }, 502);
  const rows = (await res.json()) as ProfileRow[];
  const users = rows.map((r) => ({
    id: r.id,
    role: r.role,
    name: r.name ?? "",
    phone: r.phone ?? undefined,
    avatar: r.avatar ?? undefined,
    email: r.email ?? undefined,
    authProvider: r.auth_provider ?? undefined,
    city: r.city ?? undefined,
    needsOnboarding: r.needs_onboarding ?? undefined,
    onboardedAt: r.onboarded_at ?? undefined,
    blocked: r.blocked ?? undefined,
    createdAt: r.created_at ?? undefined,
  }));
  return json({ users });
}
