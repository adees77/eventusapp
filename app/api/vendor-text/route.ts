import { z } from "zod";
import { aiFailure } from "@/lib/ai/provider";
import { writeVendorTagline } from "@/lib/ai/vendor-text";
import { allow, tooMany } from "@/lib/server/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const bodySchema = z.object({
  locale: z.enum(["ru", "en", "ky", "uz"]),
  name: z.string().max(80),
  category: z.string().max(80).optional(),
  city: z.string().max(80).optional(),
  offerTitle: z.string().max(120).optional(),
  draft: z.string().max(400).optional(),
});

/** POST /api/vendor-text — «Написать за меня»: the vendor's one-line pitch written by the model. `{text: null}` → write it locally */
export async function POST(req: Request) {
  if (!allow("vendor-text", req, { perMinute: 10, perDay: 100 })) return tooMany();
  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Invalid request" }, { status: 400 });
  try {
    const text = await writeVendorTagline(parsed.data, AbortSignal.any([req.signal, AbortSignal.timeout(15000)]));
    return Response.json({ text });
  } catch (err) {
    console.error("[vendor-text]", err);
    // status and code of each provider that refused («openai 404 model_not_found (gpt-5-mini) || deepseek 402 …»), no messages
    const reason = aiFailure()
      ?.split(" || ")
      .map((r) => r.split(":")[0])
      .join(" || ");
    return Response.json({ text: null, reason: reason || (err instanceof Error ? err.message.slice(0, 60) : "error") });
  }
}
