import { adminJson, adminRpc, hasAdminSession, sameOrigin } from "@/lib/admin/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * POST /api/admin/users/block {id, blocked} — blocks or unblocks a real account (Supabase): sets
 * profiles.blocked, bans the Auth user and ends its sessions (function admin_panel_set_blocked).
 */
export async function POST(req: Request) {
  if (!sameOrigin(req)) return adminJson({ error: "forbidden" }, 403);
  if (!(await hasAdminSession(req))) return adminJson({ error: "unauthorized" }, 401);
  const body = (await req.json().catch(() => null)) as { id?: unknown; blocked?: unknown } | null;
  if (!body || typeof body.id !== "string" || !UUID.test(body.id) || typeof body.blocked !== "boolean") return adminJson({ error: "bad_request" }, 400);

  const res = await adminRpc<boolean>("admin_panel_set_blocked", { p_user: body.id, p_blocked: body.blocked });
  if (!res.ok) return adminJson({ error: res.status === 503 ? "not_configured" : "upstream" }, res.status);
  if (!res.data) return adminJson({ error: "not_found" }, 404);
  return adminJson({ ok: true });
}
