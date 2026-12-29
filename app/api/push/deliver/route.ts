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
    const result = await deliverWebPush(parsed.data.ticket);
    if (!result) return new Response(null, { status: 204 });
    // pg_net retains the result so a rejected push can be distinguished from provider acceptance.
    return Response.json(result, {
      status: result.accepted > 0 ? 200 : 502,
      headers: { "Cache-Control": "no-store" },
    });
  } catch {
    return new Response(null, { status: 503 });
  }
}
