import { adminJson as json, adminRpc, hasAdminSession } from "@/lib/admin/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/admin/users — real sign-ups (Supabase profiles) for the admin panel. Needs the panel session
 * cookie; the database answers only with the server secret ADMIN_DB_SECRET
 * (function admin_panel_profiles_with_push).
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
  last_active_at?: string | null;
  push_subscribed: boolean | null;
  blocked: boolean | null;
  created_at: string | null;
};

export async function GET(req: Request) {
  if (!(await hasAdminSession(req))) return json({ error: "unauthorized" }, 401);
  const res = await adminRpc<ProfileRow[]>("admin_panel_profiles_with_push");
  if (!res.ok) return json({ error: res.status === 503 ? "not_configured" : "upstream" }, res.status);
  const rows = res.data;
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
    lastActiveAt: r.last_active_at ?? undefined,
    pushSubscribed: r.push_subscribed ?? undefined,
    blocked: r.blocked ?? undefined,
    createdAt: r.created_at ?? undefined,
  }));
  return json({ users });
}
