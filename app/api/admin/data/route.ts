import { adminJson as json, adminRpc, hasAdminSession } from "@/lib/admin/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/admin/data — everything the admin panel shows (vendors, posts, reviews, bookings, money,
 * documents, complaints, settings) from Supabase. Needs the panel session cookie; the database answers
 * only with the server secret (function admin_panel_snapshot, migration …_admin_panel_data.sql).
 */
export async function GET(req: Request) {
  if (!(await hasAdminSession(req))) return json({ error: "unauthorized" }, 401);
  const res = await adminRpc<Record<string, unknown> | null>("admin_panel_snapshot");
  if (!res.ok) return json({ error: res.status === 503 ? "not_configured" : "upstream" }, res.status);
  if (!res.data) return json({ error: "not_configured" }, 503);
  return json(res.data);
}
