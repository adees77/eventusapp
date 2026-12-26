import { allow, tooMany } from "@/lib/server/rate-limit";
import { vendorReply } from "@/lib/ai/vendor-agent";
import { mockVendorReply } from "@/lib/ai/vendor-mock";
import { vendorChatRequestSchema, type VendorChatReply } from "@/lib/ai/vendor-protocol";
import { readLiveVendorRequest } from "@/lib/ai/vendor-chat-context";
import { bearer, userClient } from "@/lib/supabase/server";
import type { Locale } from "@/lib/data/types";
import { adminRpc } from "@/lib/admin/db";
import { z } from "zod";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * POST /api/vendor-chat — one answer of a vendor's AI assistant in the client ↔
 * vendor chat. Same provider order as /api/chat (OpenAI → DeepSeek → Claude → scripted).
 * If the provider fails, the scripted assistant answers so the client is never left hanging.
 */
/** The vendor must not have written in the chat themselves for this long */
const OWNER_QUIET_MS = 12 * 3600_000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

interface AssistantContext {
  client_id: string;
  vendor_id: string;
  ai_assistant: boolean;
  client_blocked: boolean | null;
  client_name: string | null;
  last_owner_message_at: string | null;
  history: { from: "client" | "vendor"; text: string }[];
}

/**
 * Live chats (a conversation on the server): the thread is read from the database, the rules are
 * checked here (the caller is this chat's client, the assistant is on, the vendor has been quiet for
 * 12 hours, the last word is the client's) and the reply is written to the chat by the server.
 */
async function serverReply(req: Request, conversationId: string, locale: Locale): Promise<Response> {
  const token = bearer(req);
  const db = userClient(req);
  if (!token || !db) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const { data: { user }, error } = await db.auth.getUser(token);
  if (error || !user) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const me = user.id;
  const ctx = await adminRpc<AssistantContext | null>("assistant_context", { p_conversation: conversationId });
  if (!ctx.ok) return Response.json({ error: "Unavailable" }, { status: ctx.status });
  const c = ctx.data;
  if (!c || c.client_id !== me) return Response.json({ error: "Forbidden" }, { status: 403 });
  const quiet = !c.last_owner_message_at || Date.now() - Date.parse(c.last_owner_message_at) > OWNER_QUIET_MS;
  if (!c.ai_assistant || c.client_blocked || !quiet || c.history.at(-1)?.from !== "client") return Response.json({ posted: false });
  const { data: rows, error: messagesError } = await db.from("messages").select("id,sender_id,text,ai")
    .eq("conversation_id", conversationId).eq("system", false).order("created_at", { ascending: false }).order("id", { ascending: false }).limit(30);
  if (messagesError) return Response.json({ error: "Unavailable" }, { status: 502 });
  const latest = rows?.[0];
  if (!latest || latest.sender_id !== me || latest.text !== c.history.at(-1)?.text) return Response.json({ posted: false });
  const history = [...rows].reverse().filter((m) => m.text.trim()).map((m) => ({
    from: m.sender_id === me ? "client" as const : "vendor" as const,
    text: m.text.slice(0, 4000),
    ai: m.ai,
  }));
  if (!history.length) return Response.json({ posted: false });
  const input = await readLiveVendorRequest(db, { vendorId: c.vendor_id, clientId: me, clientName: c.client_name, locale, history });
  if (!input) return Response.json({ posted: false });
  const reply = await vendorReply(input);
  if (!reply.text) return Response.json({ posted: false });

  // A new customer message or the vendor taking over makes this generated turn stale.
  const current = await adminRpc<AssistantContext | null>("assistant_context", { p_conversation: conversationId });
  if (!current.ok || !current.data || !current.data.ai_assistant || current.data.client_blocked ||
      current.data.last_owner_message_at !== c.last_owner_message_at || JSON.stringify(current.data.history) !== JSON.stringify(c.history)) {
    return Response.json({ posted: false });
  }
  const posted = await adminRpc<string | null>("assistant_post_reply", { p_conversation: conversationId, p_text: reply.text, p_offer_ids: reply.offerIds });
  if (posted.ok && posted.data) {
    for (const q of reply.questions ?? []) await adminRpc("assistant_note_question", { p_conversation: conversationId, p_question: q, p_locale: input.locale });
  }

  return Response.json({ posted: posted.ok && !!posted.data, mode: reply.mode });
}

const liveSchema = z.object({ conversationId: z.string().regex(UUID), locale: z.enum(["ru", "en", "ky", "uz"]) });

export async function POST(req: Request) {
  if (!allow("vendor-chat", req, { perMinute: 30, perDay: 600 })) return tooMany();
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Invalid JSON" }, { status: 400 });
  }
  if (body && typeof body === "object" && "conversationId" in body) {
    const live = liveSchema.safeParse(body);
    if (!live.success) return Response.json({ error: "Invalid conversation" }, { status: 400 });
    return serverReply(req, live.data.conversationId, live.data.locale);
  }
  const parsed = vendorChatRequestSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json({ error: "Invalid request", issues: parsed.error.issues.slice(0, 5) }, { status: 400 });
  }
  try {
    return Response.json(await vendorReply(parsed.data));
  } catch (err) {
    console.error("[vendor-chat]", err);
    const fallback: VendorChatReply = { ...mockVendorReply(parsed.data), mode: "mock" };
    return Response.json(fallback);
  }
}
