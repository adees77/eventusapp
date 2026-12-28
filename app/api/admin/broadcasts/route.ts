import { z } from "zod";
import { adminJson, adminRpc, hasAdminSession, sameOrigin } from "@/lib/admin/db";
import { BROADCAST_PHOTOS_MAX, BROADCAST_PHOTO_LENGTH_MAX, type BroadcastCandidate, type BroadcastDetail, type BroadcastSummary } from "@/lib/admin/broadcasts";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function isJpeg(photo: string) {
  if (!/^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/u.test(photo)) return false;
  const bytes = Buffer.from(photo.slice(photo.indexOf(",") + 1), "base64");
  return bytes.length >= 5 && bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255 &&
    bytes[bytes.length - 2] === 255 && bytes[bytes.length - 1] === 217;
}

const schema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("preview"),
    role: z.enum(["all", "client", "vendor"]),
    activity: z.enum(["all", "active", "inactive"]),
    days: z.union([z.literal(7), z.literal(30), z.literal(90)]),
    maxPosts: z.number().int().nonnegative().max(10_000).nullable(),
    maxRequests: z.number().int().nonnegative().max(10_000).nullable(),
  }),
  z.object({
    action: z.literal("send"),
    id: z.uuid(),
    recipients: z.array(z.uuid()).min(1),
    text: z.string().trim().min(1).max(4000),
    photos: z.array(z.string().max(BROADCAST_PHOTO_LENGTH_MAX).refine(isJpeg)).max(BROADCAST_PHOTOS_MAX),
  }),
]);

export async function GET(req: Request) {
  if (!(await hasAdminSession(req))) return adminJson({ error: "unauthorized" }, 401);
  const params = new URL(req.url).searchParams;
  const media = params.get("photos");
  if (media !== null) {
    if (!z.uuid().safeParse(media).success) return adminJson({ error: "invalid_id" }, 400);
    const result = await adminRpc<string[] | null>("admin_support_broadcast_photos", { p_id: media });
    if (!result.ok || !result.data) return adminJson({ error: "unavailable" }, result.ok ? 404 : result.status);
    return adminJson({ photos: result.data });
  }
  const id = params.get("id");
  if (id !== null) {
    if (!z.uuid().safeParse(id).success) return adminJson({ error: "invalid_id" }, 400);
    const result = await adminRpc<BroadcastDetail | null>("admin_support_broadcast_detail", { p_id: id });
    if (!result.ok || !result.data) return adminJson({ error: "unavailable" }, result.ok ? 404 : result.status);
    return adminJson({ broadcast: result.data });
  }
  const result = await adminRpc<BroadcastSummary[] | null>("admin_support_broadcast_list");
  if (!result.ok || !result.data) return adminJson({ error: "unavailable" }, 503);
  return adminJson({ broadcasts: result.data });
}

export async function POST(req: Request) {
  if (!sameOrigin(req)) return adminJson({ error: "forbidden" }, 403);
  if (!(await hasAdminSession(req))) return adminJson({ error: "unauthorized" }, 401);
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return adminJson({ error: "invalid_request" }, 400);

  if (parsed.data.action === "preview") {
    const { role, activity, days, maxPosts, maxRequests } = parsed.data;
    const result = await adminRpc<BroadcastCandidate[] | null>("admin_support_broadcast_audience", {
      p_role: role, p_activity: activity, p_days: days, p_max_posts: maxPosts, p_max_requests: maxRequests,
    });
    if (!result.ok || !result.data) return adminJson({ error: "unavailable" }, 503);
    return adminJson({ recipients: result.data });
  }

  const { id, recipients, text, photos } = parsed.data;
  const result = await adminRpc<number | null>("admin_support_broadcast_send", {
    p_id: id, p_users: recipients, p_text: text, p_photos: photos,
  });
  if (!result.ok || result.data === null) return adminJson({ error: "unavailable" }, 503);
  return adminJson({ count: result.data });
}
