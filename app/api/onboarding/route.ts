import { allow, tooMany } from "@/lib/server/rate-limit";
import { z } from "zod";
import { extractOnboardingFields } from "@/lib/ai/onboarding-extract";
import { talkOnboarding } from "@/lib/ai/onboarding-talk";
import { aiFailure } from "@/lib/ai/provider";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const bodySchema = z.object({
  step: z.string().max(32),
  text: z.string().min(1).max(1000),
  today: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  /** the chat's context: with it the model also writes the assistant's reply */
  talk: z
    .object({
      locale: z.enum(["ru", "en", "ky", "uz"]),
      known: z.record(z.string().max(40), z.string().max(200)),
      missing: z.array(z.string().max(32)).max(20),
      history: z.array(z.object({ from: z.enum(["bot", "user"]), text: z.string().max(1200) })).max(12),
    })
    .optional(),
});

/**
 * POST /api/onboarding — one onboarding message. With `talk` the model answers like a person
 * (`say` + the next question `ask` for step `next`) and extracts the facts; without it, extraction
 * only. `{ fields: null }` and no `say` mean "no AI configured or nothing found": the chat then talks
 * from its script. Keys stay on the server.
 */
export async function POST(req: Request) {
  if (!allow("onboarding", req, { perMinute: 20, perDay: 200 })) return tooMany();
  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Invalid request" }, { status: 400 });
  const { step, text, today, talk } = parsed.data;
  if (talk) {
    try {
      const out = await talkOnboarding({ step, text, today, ...talk }, AbortSignal.any([req.signal, AbortSignal.timeout(15000)]));
      if (out) return Response.json({ mode: "talk", ...out });
    } catch (err) {
      console.error("[onboarding] talk", err);
    }
  }
  try {
    const timeout = AbortSignal.timeout(8000);
    const { mode, fields } = await extractOnboardingFields(step, text, today, AbortSignal.any([req.signal, timeout]));
    return Response.json({ mode, fields });
  } catch (err) {
    console.error("[onboarding]", err);
    // what went wrong with the model, without secrets («openai 429 insufficient_quota»): visible to whoever runs the site
    return Response.json({ mode: "error", fields: null, reason: aiFailure() ?? (err instanceof Error ? err.message.slice(0, 60) : "error") });
  }
}
