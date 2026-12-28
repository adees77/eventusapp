import { z } from "zod";
import { adminJson as json, adminRpc, hasAdminSession, sameOrigin } from "@/lib/admin/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const id = z.string().uuid();
const ltext = z.object({ ru: z.string().max(600), en: z.string().max(600) });
const body = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("vendor"),
    payload: z.object({
      id,
      hidden: z.boolean().optional(),
      verified: z.boolean().optional(),
      promoted: z.boolean().optional(),
      name: z.string().max(80).optional(),
      category: z.string().max(40).optional(),
      city: z.string().max(40).optional(),
      tagline: ltext.optional(),
    }),
  }),
  z.object({ action: z.literal("post_hidden"), payload: z.object({ id, hidden: z.boolean() }) }),
  z.object({ action: z.literal("post_promoted"), payload: z.object({ id, promoted: z.boolean() }) }),
  z.object({ action: z.literal("review_hidden"), payload: z.object({ id, hidden: z.boolean() }) }),
  z.object({
    action: z.literal("review_document"),
    payload: z.object({ id, status: z.enum(["approved", "rejected"]), note: z.string().max(300).optional() }),
  }),
  z.object({ action: z.literal("decide_verification"), payload: z.object({ id, approve: z.boolean(), note: z.string().max(300).optional() }) }),
  z.object({ action: z.literal("resolve_complaint"), payload: z.object({ id, hide: z.boolean() }) }),
  z.object({ action: z.literal("resolve_dispute"), payload: z.object({ id, resolution: z.enum(["release", "refund"]) }) }),
  z.object({
    action: z.literal("settings"),
    payload: z
      .object({
        feePercent: z.number(),
        feeMode: z.enum(["percent", "fixed"]),
        categoryFees: z.record(z.string().max(40), z.number().min(0).max(100_000_000)),
        defaultPrepayPercent: z.number(),
        autoReleaseDays: z.number(),
        autoHideComplaints: z.number(),
        lowRatingThreshold: z.number(),
        requiredDocs: z.array(z.enum(["passport", "registration", "license", "contract"])),
        notifyOnComplaint: z.boolean(),
        hideUnverified: z.boolean(),
        hidePrices: z.boolean(),
        supportPhone: z.string().max(40),
        supportEmail: z.string().max(80),
      })
      .partial(),
  }),
  z.object({
    action: z.literal("category_add"),
    payload: z.object({
      id: z.string().regex(/^[a-z0-9-]{2,40}$/),
      name: z.object({ ru: z.string().min(1).max(60), en: z.string().min(1).max(60) }),
      icon: z.string().min(1).max(30).optional(),
    }),
  }),
  z.object({
    action: z.literal("category_update"),
    payload: z.object({
      id: z.string().min(1).max(40),
      name: z.object({
        ru: z.string().min(1).max(60),
        en: z.string().min(1).max(60),
        ky: z.string().max(60).optional(),
        uz: z.string().max(60).optional(),
      }),
      icon: z.string().min(1).max(30).optional(),
    }),
  }),
  z.object({
    action: z.literal("category_remove"),
    payload: z.object({ id: z.string().min(1).max(40) }),
  }),
]);

/** POST /api/admin/act {action, payload} — one moderation action on the real data (function admin_panel_act) */
export async function POST(req: Request) {
  if (!sameOrigin(req)) return json({ error: "forbidden" }, 403);
  if (!(await hasAdminSession(req))) return json({ error: "unauthorized" }, 401);
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return json({ error: "bad_request" }, 400);
  const { action, payload } = parsed.data;
  const res = action === "post_promoted"
    ? await adminRpc<boolean>("admin_panel_set_post_promoted", { p_post: payload.id, p_promoted: payload.promoted })
    : await adminRpc<boolean>("admin_panel_act", { p_action: action, p: payload });
  if (!res.ok) return json({ error: res.status === 503 ? "not_configured" : "upstream" }, res.status);
  if (!res.data) return json({ error: "not_applied" }, 409);
  return json({ ok: true });
}
