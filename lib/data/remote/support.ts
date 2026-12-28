"use client";

/**
 * Support chats on the server (Supabase, live mode). A user reads and writes their own thread
 * directly (table support_messages under RLS); the admin panel has no Supabase session, so it goes
 * through its own server: GET/POST /api/admin/support → admin_panel_support* functions.
 */
import { isSupabaseConfigured, supabase } from "@/lib/supabase/client";
import { useDataStore } from "../store";
import type { Message, SupportMessage } from "../types";
import { messageFromRow } from "./deals";
import { isServerId } from "./invitations";
import { adminOnServer } from "./admin";
import { getMode } from "@/lib/demo/mode";

type Row = Record<string, unknown>;

export const supportOnServer = (userId: string) => isSupabaseConfigured() && getMode() === "live" && isServerId(userId);
export { adminOnServer as supportAdminOnServer };

export const supportFromRow = (r: Row): SupportMessage => ({
  id: String(r.id),
  userId: String(r.user_id),
  fromSupport: r.from_support === true,
  text: String(r.text ?? ""),
  createdAt: String(r.created_at),
  ...(typeof r.broadcast_id === "string" && { broadcastId: r.broadcast_id }),
  ...(typeof r.reply_to === "string" && { replyTo: r.reply_to }),
  ...(typeof r.photo_count === "number" && r.photo_count > 0 && { photoCount: r.photo_count }),
  ...(typeof r.read_at === "string" && r.read_at ? { readAt: r.read_at } : {}),
});

/** Replace the server's messages of the given threads (all threads when `users` is omitted) */
function put(rows: SupportMessage[], users?: string[]) {
  useDataStore.getState().update((d) => {
    const own = (m: SupportMessage) => (users ? users.includes(m.userId) : true) && isServerId(m.id);
    return { ...d, supportMessages: [...(d.supportMessages ?? []).filter((m) => !own(m)), ...rows] };
  });
}

// ── The user's own thread ─────────────────────────────────────

// the table is newer than the generated types: reach it untyped
const table = () => (supabase() as unknown as { from: (t: string) => ReturnType<ReturnType<typeof supabase>["from"]> }).from("support_messages");

export async function pullSupport(me: string): Promise<void> {
  if (!supportOnServer(me)) return;
  const { data, error } = await table().select("*").eq("user_id", me).order("created_at", { ascending: false }).limit(500);
  if (error) throw new Error(`support pull: ${error.message}`);
  put(((data ?? []) as Row[]).map(supportFromRow), [me]);
}

export async function sendSupportOnServer(me: string, text: string, replyTo?: string): Promise<void> {
  const { data, error } = await table().insert({ user_id: me, text, ...(replyTo && { reply_to: replyTo }) }).select().single();
  if (error) throw new Error(`support send: ${error.message}`);
  const m = supportFromRow(data as Row);
  useDataStore.getState().update((d) => ({ ...d, supportMessages: [...(d.supportMessages ?? []).filter((x) => x.id !== m.id), m] }));
}

export async function readSupportPhotos(messageId: string) {
  const db = supabase() as unknown as {
    rpc: (name: string, args: { p_message: string }) => Promise<{ data: string[] | null; error: unknown }>;
  };
  const { data, error } = await db.rpc("support_broadcast_photos", { p_message: messageId });
  if (error) throw error;
  return data ?? [];
}

export async function markSupportReadOnServer(): Promise<void> {
  const { error } = await (supabase() as unknown as { rpc: (f: string) => Promise<{ error: { message: string } | null }> }).rpc("mark_support_read");
  if (error) console.warn("[support] read", error.message);
}

// ── The admin panel ───────────────────────────────────────────

export async function pullSupportAdmin(): Promise<void> {
  const res = await fetch("/api/admin/support", { cache: "no-store", credentials: "same-origin" });
  if (!res.ok) throw new Error(`admin support: ${res.status}`);
  const { messages } = (await res.json()) as { messages: Row[] };
  put(messages.map(supportFromRow));
}

export async function adminSupportAct(action: "reply" | "read", userId: string, text?: string): Promise<void> {
  const res = await fetch("/api/admin/support", {
    method: "POST",
    headers: { "content-type": "application/json" },
    credentials: "same-origin",
    body: JSON.stringify({ action, user: userId, text }),
  });
  if (!res.ok) throw new Error(`admin support ${action}: ${res.status}`);
  await pullSupportAdmin();
}

/** A client↔vendor chat as the panel reads it (a dispute, a booking): messages only, read-only */
export async function pullConversationAdmin(conversationId: string): Promise<void> {
  const res = await fetch(`/api/admin/support?conversation=${encodeURIComponent(conversationId)}`, { cache: "no-store", credentials: "same-origin" });
  if (!res.ok) throw new Error(`admin conversation: ${res.status}`);
  const { messages } = (await res.json()) as { messages: Row[] };
  const ms: Message[] = messages.map((m) => messageFromRow(m as Parameters<typeof messageFromRow>[0]));
  useDataStore.getState().update((d) => ({
    ...d,
    messages: [...d.messages.filter((m) => m.conversationId !== conversationId), ...ms],
  }));
}
