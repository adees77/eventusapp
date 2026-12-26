import { z } from "zod";
import { adminJson, adminRpc, hasAdminSession, sameOrigin } from "@/lib/admin/db";
import { isFreedomPayConfigured } from "@/lib/payments/freedompay/server";
import { isServiceConfigured } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const audience = z.enum(["client", "vendor", "all"]);
const days = z.union([z.literal(0), z.literal(7), z.literal(30)]);
const bodySchema = z.discriminatedUnion("action", [
  z.object({ action: z.enum(["preview", "send"]), audience, days, reinstall: z.boolean() }),
  z.object({ action: z.literal("chatGate"), enabled: z.boolean() }),
]);

type GateState = { enabled: boolean; has_deposit: boolean };

const paymentReady = () => process.env.NEXT_PUBLIC_PAYMENT_PROVIDER === "freedompay" &&
  process.env.FREEDOMPAY_TESTING !== "1" && isFreedomPayConfigured() && isServiceConfigured();

export async function GET(req: Request) {
  if (!(await hasAdminSession(req))) return adminJson({ error: "unauthorized" }, 401);
  const result = await adminRpc<GateState | null>("admin_vendor_chat_gate", { p_enabled: null });
  if (!result.ok || result.data === null) return adminJson({ error: "unavailable" }, 503);
  return adminJson({ enabled: result.data.enabled, paymentReady: paymentReady() && result.data.has_deposit });
}

export async function POST(req: Request) {
  if (!sameOrigin(req)) return adminJson({ error: "forbidden" }, 403);
  if (!(await hasAdminSession(req))) return adminJson({ error: "unauthorized" }, 401);
  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return adminJson({ error: "bad_request" }, 400);
  const body = parsed.data;
  if (body.action === "chatGate") {
    if (body.enabled && !paymentReady()) return adminJson({ error: "payment_not_ready" }, 409);
    const result = await adminRpc<GateState | null>("admin_vendor_chat_gate", { p_enabled: body.enabled });
    if (!result.ok || result.data === null) return adminJson({ error: "unavailable" }, 503);
    if (body.enabled && !result.data.enabled) return adminJson({ error: "payment_not_ready" }, 409);
    return adminJson({ enabled: result.data.enabled, paymentReady: paymentReady() && result.data.has_deposit });
  }
  const result = await adminRpc<number | null>("admin_release_notice", {
    p_release: process.env.NEXT_PUBLIC_BUILD_ID,
    p_audience: body.audience,
    p_days: body.days,
    p_send: body.action === "send",
    p_reinstall: body.reinstall,
  });
  if (!result.ok || result.data === null) return adminJson({ error: "unavailable" }, 503);
  return adminJson({ count: result.data });
}
