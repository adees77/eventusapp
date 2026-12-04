import { adminJson as json, adminRpc, hasAdminSession } from "@/lib/admin/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MIME = new Set(["application/pdf", "image/jpeg", "image/png", "image/webp"]);

/**
 * GET /api/admin/documents/:id — a vendor's verification paper, opened in the panel. Needs the panel
 * session cookie; the file comes from admin_panel.document_files via admin_panel_document_file (secret).
 */
export async function GET(req: Request, ctx: RouteContext<"/api/admin/documents/[id]">) {
  if (!(await hasAdminSession(req))) return json({ error: "unauthorized" }, 401);
  const { id } = await ctx.params;
  if (!UUID.test(id)) return json({ error: "bad_request" }, 400);
  const res = await adminRpc<{ mime: string; name: string; data: string } | null>("admin_panel_document_file", { p_doc: id });
  if (!res.ok) return json({ error: res.status === 503 ? "not_configured" : "upstream" }, res.status);
  if (!res.data || !MIME.has(res.data.mime)) return json({ error: "not_found" }, 404);
  const name = encodeURIComponent(res.data.name || "document");
  return new Response(Buffer.from(res.data.data, "base64"), {
    headers: {
      "content-type": res.data.mime,
      "content-disposition": `inline; filename*=UTF-8''${name}`,
      "cache-control": "private, no-store",
      // only the four allowed types are served, never sniffed into anything else
      "x-content-type-options": "nosniff",
    },
  });
}
