import { allow, tooMany } from "@/lib/server/rate-limit";
import { z } from "zod";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const bodySchema = z.object({ lang: z.enum(["ru", "ky", "uz", "en"]) });

/**
 * POST /api/voice — a one-minute client secret for live transcription (OpenAI Realtime). The browser
 * then streams the microphone straight to OpenAI; the API key stays here. 503 → no OpenAI, and the
 * browser falls back to its own speech recognition.
 */
export async function POST(req: Request) {
  if (!allow("voice", req, { perMinute: 10, perDay: 100 })) return tooMany();
  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Invalid request" }, { status: 400 });
  const key = process.env.OPENAI_API_KEY;
  const forced = process.env.AI_PROVIDER;
  if (!key || (forced && forced !== "openai")) return Response.json({ error: "Unavailable" }, { status: 503 });

  const create = (language?: string) =>
    fetch(`${process.env.OPENAI_BASE_URL || "https://api.openai.com/v1"}/realtime/client_secrets`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
      body: JSON.stringify({
        expires_after: { anchor: "created_at", seconds: 60 },
        session: {
          type: "transcription",
          audio: {
            input: {
              transcription: {
                model: process.env.OPENAI_TRANSCRIBE_MODEL || "gpt-realtime-whisper",
                delay: "low",
                ...(language ? { language } : {}),
              },
              // this model has no voice activity detection: the browser commits the audio itself
              turn_detection: null,
            },
          },
        },
      }),
    });

  let res = await create(parsed.data.lang);
  // an unsupported language code is rejected: let the model detect the language
  if (res.status === 400) res = await create();
  if (!res.ok) {
    console.error("[voice]", res.status, (await res.text()).slice(0, 500));
    return Response.json({ error: "Unavailable" }, { status: 503 });
  }
  const { value } = (await res.json()) as { value?: string };
  if (!value) return Response.json({ error: "Unavailable" }, { status: 503 });
  return Response.json({ secret: value }, { headers: { "Cache-Control": "no-store" } });
}
