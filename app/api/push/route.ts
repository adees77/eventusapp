import { z } from "zod";
import { adminRpc } from "@/lib/admin/db";
import { bearer, userClient } from "@/lib/supabase/server";
import { allow, tooMany } from "@/lib/server/rate-limit";
import { getWebPushKeys, trustedPushEndpoint } from "@/lib/server/web-push";

export const runtime = "nodejs";

const endpoint = z.string().max(2048).refine(trustedPushEndpoint);
const preference = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("enable"),
    endpoint,
    p256dh: z.string().regex(/^[A-Za-z0-9_-]{87}=?$/),
    auth: z.string().regex(/^[A-Za-z0-9_-]{22}={0,2}$/),
    locale: z.enum(["ru", "ky", "uz", "en"]),
  }),
  z.object({ action: z.literal("status"), endpoint }),
  z.object({ action: z.literal("disable"), endpoint }),
]);

async function signedIn(req: Request) {
  const token = bearer(req);
  const db = userClient(req);
  if (!token || !db) return null;
  const { data: { user }, error } = await db.auth.getUser(token);
  return error ? null : user;
}

export async function GET(req: Request) {
  if (!allow("push-preference", req, { perMinute: 40, perDay: 500 })) return tooMany();
  if (!await signedIn(req)) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const keys = await getWebPushKeys(true);
  return keys ? Response.json({ publicKey: keys.publicKey }, { headers: { "Cache-Control": "no-store" } })
    : Response.json({ error: "Unavailable" }, { status: 503 });
}

export async function POST(req: Request) {
  if (!allow("push-preference", req, { perMinute: 40, perDay: 500 })) return tooMany();
  const user = await signedIn(req);
  if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const parsed = preference.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Invalid subscription" }, { status: 400 });
  const { action, endpoint } = parsed.data;
  const result = await adminRpc<boolean | null>("eventus_push_preference", {
    p_user: user.id,
    p_action: action,
    p_endpoint: endpoint,
    ...(parsed.data.action === "enable" && {
      p_p256dh: parsed.data.p256dh,
      p_auth: parsed.data.auth,
      p_locale: parsed.data.locale,
    }),
  });
  if (!result.ok) return Response.json({ error: "Unavailable" }, { status: 503 });
  if (result.data === null) return Response.json({ error: "Forbidden" }, { status: 403 });
  return Response.json({ enabled: result.data }, { headers: { "Cache-Control": "no-store" } });
}
