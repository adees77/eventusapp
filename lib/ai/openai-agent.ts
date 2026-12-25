import "server-only";
import type { ChatContentBlock, ChatContext, ChatEvent, ChatMessage } from "./protocol";
import { SYSTEM_PROMPT, contextPrompt } from "./system-prompt";
import { TOOL_DEFINITIONS } from "./tool-defs";
import { VENDOR_SELF_PROMPT, VENDOR_SELF_TOOLS, vendorSelfContext } from "./vendor-self";
import { chatCompletions } from "./provider";

/**
 * OpenAI and DeepSeek (Chat Completions API).
 * Our transcript is stored in Anthropic block format (text / tool_use /
 * tool_result); here we translate it to OpenAI messages and translate the
 * streamed answer back, so the browser and the tool loop stay unchanged.
 */

type OAIToolCall = { id: string; type: "function"; function: { name: string; arguments: string } };
type OAIMessage =
  | { role: "system" | "user"; content: string }
  | { role: "assistant"; content: string | null; tool_calls?: OAIToolCall[] }
  | { role: "tool"; tool_call_id: string; content: string };

const asOAI = (defs: { name: string; description: string; input_schema: unknown }[]) =>
  defs.map((t) => ({ type: "function" as const, function: { name: t.name, description: t.description, parameters: t.input_schema } }));
const OAI_TOOLS = asOAI(TOOL_DEFINITIONS);
const OAI_VENDOR_TOOLS = asOAI(VENDOR_SELF_TOOLS);

function toOpenAI(messages: ChatMessage[], ctx: ChatContext): OAIMessage[] {
  const system = ctx.persona === "vendor" ? `${VENDOR_SELF_PROMPT}\n\n${vendorSelfContext(ctx)}` : `${SYSTEM_PROMPT}\n\n${contextPrompt(ctx)}`;
  const out: OAIMessage[] = [{ role: "system", content: system }];
  for (const m of messages) {
    if (typeof m.content === "string") {
      out.push({ role: m.role, content: m.content } as OAIMessage);
      continue;
    }
    const blocks = (m.content ?? []) as ChatContentBlock[];
    if (m.role === "assistant") {
      const text = blocks.map((b) => (b.type === "text" ? b.text : "")).join("");
      const calls: OAIToolCall[] = blocks.flatMap((b) =>
        b.type === "tool_use"
          ? [{ id: b.id, type: "function" as const, function: { name: b.name, arguments: JSON.stringify(b.input ?? {}) } }]
          : [],
      );
      out.push({ role: "assistant", content: text || null, ...(calls.length ? { tool_calls: calls } : {}) });
    } else {
      for (const b of blocks) {
        if (b.type === "tool_result") {
          const content =
            typeof b.content === "string"
              ? b.content
              : (b.content ?? []).map((c) => (c.type === "text" ? c.text : "")).join("");
          out.push({ role: "tool", tool_call_id: b.tool_use_id, content });
        } else if (b.type === "text") {
          out.push({ role: "user", content: b.text });
        }
      }
    }
  }
  return out;
}

export async function* streamOpenAITurn(
  mode: "openai" | "deepseek",
  messages: ChatMessage[],
  ctx: ChatContext,
  signal?: AbortSignal,
): AsyncGenerator<ChatEvent> {
  const body = { messages: toOpenAI(messages, ctx), tools: ctx.persona === "vendor" ? OAI_VENDOR_TOOLS : OAI_TOOLS, tool_choice: "auto" };
  let res = await chatCompletions(mode, "chat", { ...body, stream: true }, signal, false);
  let streamed = true;
  if (res.status === 400) {
    const detail = await res.text();
    console.error("[chat]", mode, detail.slice(0, 500));
    // OpenAI refuses to stream some models until the organization is verified
    if (!/"param":\s*"stream"/.test(detail)) {
      yield { type: "error", message: "api_400" };
      return;
    }
    res = await chatCompletions(mode, "chat", body, signal, false);
    streamed = false;
  }

  if (!res.ok || !res.body) {
    const status = res.status;
    yield { type: "error", message: status === 401 ? "auth" : status === 429 ? "rate_limited" : `api_${status}` };
    return;
  }

  let text = "";
  const calls = new Map<number, { id: string; name: string; args: string }>();
  let finish: string | null = null;

  const reader = (streamed ? res.body : await asStream(res)).getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let idx;
    while ((idx = buffer.indexOf("\n")) !== -1) {
      const line = buffer.slice(0, idx).trim();
      buffer = buffer.slice(idx + 1);
      if (!line.startsWith("data:")) continue;
      const data = line.slice(5).trim();
      if (data === "[DONE]") continue;
      let chunk: {
        choices?: {
          delta?: { content?: string | null; tool_calls?: { index: number; id?: string; function?: { name?: string; arguments?: string } }[] };
          finish_reason?: string | null;
        }[];
      };
      try {
        chunk = JSON.parse(data);
      } catch {
        continue;
      }
      const choice = chunk.choices?.[0];
      if (!choice) continue;
      const d = choice.delta;
      if (d?.content) {
        text += d.content;
        yield { type: "text", text: d.content };
      }
      for (const tc of d?.tool_calls ?? []) {
        let entry = calls.get(tc.index);
        if (!entry) {
          entry = { id: tc.id ?? `call_${tc.index}`, name: tc.function?.name ?? "", args: "" };
          calls.set(tc.index, entry);
          if (entry.name) yield { type: "tool", name: entry.name };
        }
        if (tc.id) entry.id = tc.id;
        if (tc.function?.name && !entry.name) entry.name = tc.function.name;
        if (tc.function?.arguments) entry.args += tc.function.arguments;
      }
      if (choice.finish_reason) finish = choice.finish_reason;
    }
  }

  const content: ChatContentBlock[] = [];
  if (text.trim()) content.push({ type: "text", text });
  const toolUses = [...calls.values()].filter((c) => c.name);
  // A truncated answer (finish "length") must not run half-parsed tool calls
  const runTools = finish === "tool_calls" && toolUses.length > 0;
  if (runTools) {
    for (const c of toolUses) {
      let input: unknown = {};
      try {
        input = c.args ? JSON.parse(c.args) : {};
      } catch {
        input = { __invalid_json: c.args.slice(0, 200) };
      }
      content.push({ type: "tool_use", id: c.id, name: c.name, input: input as Record<string, unknown> });
    }
  }
  if (!content.length) content.push({ type: "text", text: "…" });
  yield { type: "done", content, stop_reason: runTools ? "tool_use" : finish === "length" ? "max_tokens" : "end_turn" };
}

/** A whole (non-streamed) completion re-shaped as one stream chunk */
async function asStream(res: Response): Promise<ReadableStream<Uint8Array>> {
  const data = (await res.json()) as {
    choices?: { message?: { content?: string | null; tool_calls?: OAIToolCall[] }; finish_reason?: string | null }[];
  };
  const c = data.choices?.[0];
  const delta = { content: c?.message?.content, tool_calls: c?.message?.tool_calls?.map((t, index) => ({ ...t, index })) };
  return new Response(`data: ${JSON.stringify({ choices: [{ delta, finish_reason: c?.finish_reason }] })}\n`).body!;
}
