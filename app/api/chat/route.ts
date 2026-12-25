import { allow, tooMany } from "@/lib/server/rate-limit";
import { streamClaudeTurn } from "@/lib/ai/claude-agent";
import { streamOpenAITurn } from "@/lib/ai/openai-agent";
import { aiProviders } from "@/lib/ai/provider";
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
  const providers = aiProviders();
  const turn = answer(messages, context, providers, req.signal);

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
      "X-Eventus-Mode": providers[0] ?? "mock",
    },
  });
}

/** Try the next provider only before the current turn has emitted content or tool calls. */
async function* answer(
  messages: ChatRequest["messages"],
  context: ChatRequest["context"],
  providers: ReturnType<typeof aiProviders>,
  signal: AbortSignal,
): AsyncGenerator<ChatEvent> {
  for (const mode of providers) {
    if (signal.aborted) return;
    const timeout = AbortSignal.any([signal, AbortSignal.timeout(12000)]);
    const turn = mode === "claude" ? streamClaudeTurn(messages, context, timeout) : streamOpenAITurn(mode, messages, context, timeout);
    let started = false;
    try {
      for await (const event of turn) {
        if (signal.aborted) return;
        if (!started && (event.type === "error" || (event.type === "done" && !event.content.length))) {
          console.warn("[chat] provider unavailable before reply", mode, event.type === "error" ? event.message : "empty");
          break;
        }
        if (!started) {
          started = true;
          yield { type: "mode", mode };
        }
        yield event;
      }
      if (started) return;
    } catch (err) {
      if (started) throw err;
      console.warn("[chat] provider unavailable", mode, err instanceof Error ? err.name : "unknown");
    }
  }
  if (signal.aborted) return;
  yield { type: "mode", mode: "mock" };
  yield* context.persona === "vendor" ? streamVendorSelfMock(messages, context) : streamMockTurn(messages, context);
}
