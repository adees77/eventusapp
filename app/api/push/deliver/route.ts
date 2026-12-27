import { z } from "zod";
import { allow, tooMany } from "@/lib/server/rate-limit";
import { deliverWebPush } from "@/lib/server/web-push";

export const runtime = "nodejs";
export const maxDuration = 15;
const ticketSchema = z.object({ ticket: z.uuid() });

export async function POST(req: Request) {
  if (!allow("push-delivery", req, { perMinute: 300, perDay: 10_000 })) return tooMany();
  const parsed = ticketSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return new Response(null, { status: 400 });
  try {
    await deliverWebPush(parsed.data.ticket);
    return new Response(null, { status: 204 });
  } catch {
    return new Response(null, { status: 503 });
  }
}
