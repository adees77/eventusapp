import { adminJson, adminRpc, hasAdminSession, sameOrigin } from "@/lib/admin/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * GET /api/admin/support — every support thread (admin_panel_support).
 * GET /api/admin/support?conversation=<id> — one client↔vendor chat, read-only (admin_panel_conversation).
 */
export async function GET(req: Request) {
  if (!(await hasAdminSession(req))) return adminJson({ error: "unauthorized" }, 401);
  const conversation = new URL(req.url).searchParams.get("conversation");
  if (conversation !== null) {
    if (!UUID.test(conversation)) return adminJson({ error: "bad_request" }, 400);
    const res = await adminRpc<unknown[] | null>("admin_panel_conversation", { p_conversation: conversation });
    if (!res.ok) return adminJson({ error: res.status === 503 ? "not_configured" : "upstream" }, res.status);
    return adminJson({ messages: res.data ?? [] });
  }
  const res = await adminRpc<unknown[] | null>("admin_panel_support", {});
  if (!res.ok) return adminJson({ error: res.status === 503 ? "not_configured" : "upstream" }, res.status);
  return adminJson({ messages: res.data ?? [] });
}

/** POST /api/admin/support {action: "reply" | "read", user, text?} — the panel answers a thread or marks it read */
export async function POST(req: Request) {
  if (!sameOrigin(req)) return adminJson({ error: "forbidden" }, 403);
  if (!(await hasAdminSession(req))) return adminJson({ error: "unauthorized" }, 401);
  const body = (await req.json().catch(() => null)) as { action?: unknown; user?: unknown; text?: unknown } | null;
  if (!body || (body.action !== "reply" && body.action !== "read") || typeof body.user !== "string" || !UUID.test(body.user))
    return adminJson({ error: "bad_request" }, 400);
  const text = typeof body.text === "string" ? body.text.trim().slice(0, 4000) : "";
  if (body.action === "reply" && !text) return adminJson({ error: "bad_request" }, 400);
  const res = await adminRpc<boolean>("admin_panel_support_act", { p_action: body.action, p_user: body.user, p_text: text || null });
  if (!res.ok) return adminJson({ error: res.status === 503 ? "not_configured" : "upstream" }, res.status);
  if (!res.data) return adminJson({ error: "not_found" }, 404);
  return adminJson({ ok: true });
}
