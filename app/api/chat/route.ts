import { allow, tooMany } from "@/lib/server/rate-limit";
import { streamClaudeTurn } from "@/lib/ai/claude-agent";
import { streamOpenAITurn } from "@/lib/ai/openai-agent";
import { aiMode } from "@/lib/ai/provider";
import { streamMockTurn } from "@/lib/ai/mock-agent";
import { streamVendorSelfMock } from "@/lib/ai/vendor-self-mock";
import { chatRequestSchema, sse, type ChatEvent, type ChatRequest } from "@/lib/ai/protocol";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * POST /api/chat — one assistant turn as Server-Sent Events.
 * The model is picked by lib/ai/provider.ts (OpenAI → DeepSeek → Claude →
 * scripted demo agent). Keys never leave the server.
 */
export async function POST(req: Request) {
  if (!allow("chat", req, { perMinute: 20, perDay: 400 })) return tooMany();
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const parsed = chatRequestSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json({ error: "Invalid request", issues: parsed.error.issues.slice(0, 5) }, { status: 400 });
  }
  const { messages, context } = parsed.data as unknown as ChatRequest;
  const mode = aiMode();
  const turn: AsyncGenerator<ChatEvent> =
    mode === "openai" || mode === "deepseek"
      ? streamOpenAITurn(mode, messages, context)
      : mode === "claude"
        ? streamClaudeTurn(messages, context)
        : context.persona === "vendor"
          ? streamVendorSelfMock(messages, context)
          : streamMockTurn(messages, context);

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      try {
        for await (const event of turn) {
          if (req.signal.aborted) break;
          controller.enqueue(encoder.encode(sse(event)));
        }
      } catch (err) {
        console.error("[chat]", err);
        controller.enqueue(encoder.encode(sse({ type: "error", message: "server" })));
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Eventus-Mode": mode,
    },
  });
}
