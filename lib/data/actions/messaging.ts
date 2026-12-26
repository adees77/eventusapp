"use client";

/** Client ↔ vendor conversations and messages. */
import { routes } from "@/lib/routes";
import { notify } from "./notifications";
import { demoFeature } from "@/lib/demo/mode";
import { assert, can } from "../policies";
import { getDB } from "../store";
import type { Message } from "../types";
import { currentActor, now, uid, update } from "./_core";
import * as remote from "../remote/deals";

// ── Messaging ─────────────────────────────────────────────────

/** Find or create the conversation between a client and a vendor (optionally for a booking). */
export async function ensureConversation(vendorId: string, bookingId?: string): Promise<string> {
  const actor = currentActor();
  const db = getDB();
  assert(!!bookingId || !db.vendors.some((v) => v.id === vendorId && v.ownerId === actor.id), "ensureConversation:ownVendor");
  const clientId = actor.role === "client" ? actor.id : db.bookings.find((b) => b.id === bookingId)?.clientId;
  if (!clientId) throw new Error("No client for conversation");
  if (remote.dealsOnServer(actor.id)) return remote.ensureConversationOnServer(actor.id, vendorId, bookingId);
  const existing =
    db.conversations.find((c) => bookingId && c.bookingId === bookingId) ??
    db.conversations.find((c) => c.clientId === clientId && c.vendorId === vendorId && (!bookingId || !c.bookingId));
  if (existing) {
    if (bookingId && !existing.bookingId) {
      update((d) => ({
        ...d,
        conversations: d.conversations.map((c) => (c.id === existing.id ? { ...c, bookingId } : c)),
      }));
    }
    return existing.id;
  }
  const id = uid("c");
  const ts = now();
  update((d) => ({
    ...d,
    conversations: [...d.conversations, { id, clientId, vendorId, bookingId, createdAt: ts, updatedAt: ts, readAt: {} }],
  }));
  return id;
}

function pushMessage(m: Message) {
  update((d) => ({
    ...d,
    messages: [...d.messages, m],
    conversations: d.conversations.map((c) =>
      c.id === m.conversationId
        ? { ...c, updatedAt: m.createdAt, readAt: m.system || m.ai ? c.readAt : { ...c.readAt, [m.senderId]: m.createdAt } }
        : c,
    ),
  }));
}

export function addSystemMessage(conversationId: string, code: string) {
  pushMessage({ id: uid("m"), conversationId, senderId: "system", text: code, system: true, createdAt: now() });
}

export async function sendMessage(conversationId: string, text: string) {
  const actor = currentActor();
  const db = getDB();
  const c = db.conversations.find((x) => x.id === conversationId);
  if (!c) throw new Error("Conversation not found");
  assert(can.sendMessage(actor, db, c), "sendMessage");
  const clean = text.trim().slice(0, 4000);
  if (!clean) return;
  if (remote.dealsOnServer(actor.id)) {
    await remote.sendMessageOnServer(actor.id, conversationId, clean);
    return;
  }
  pushMessage({ id: uid("m"), conversationId, senderId: actor.id, text: clean, createdAt: now() });
}

/**
 * The vendor's AI assistant answers the client in the vendor's own chat. The
 * message is sent as the vendor (so the chat reads like talking to them) and
 * marked `ai`, so both sides can see an assistant wrote it.
 */
export async function postAssistantReply(conversationId: string, text: string, offerIds: string[] = [], questions: string[] = []) {
  const actor = currentActor();
  const db = getDB();
  const c = db.conversations.find((x) => x.id === conversationId);
  if (!c) throw new Error("Conversation not found");
  assert(can.assistantReply(actor, db, c), "assistantReply");
  const v = db.vendors.find((x) => x.id === c.vendorId)!;
  const clean = text.trim().slice(0, 4000);
  const offers = offerIds.filter((id) => db.offers.some((o) => o.id === id && o.vendorId === v.id && o.active)).slice(0, 3);
  if (!clean) return;
  pushMessage({ id: uid("m"), conversationId, senderId: v.ownerId, text: clean, createdAt: now(), ai: true, ...(offers.length ? { offerIds: offers } : {}) });
  // questions the card could not answer wait for the vendor in their own assistant (local data; live: the server notes them)
  const fresh = questions
    .map((q) => q.trim().slice(0, 300))
    .filter((q) => q.length >= 3 && !(v.aiKnowledge ?? []).some((k) => k.q.toLowerCase() === q.toLowerCase()));
  if (fresh.length) {
    notify(v.ownerId, "message", { ru: "ИИ нужна подсказка, чтобы ответить клиенту", en: "Your AI needs a detail to answer a client" }, routes.vendorAssistant);
    update((d) => ({
      ...d,
      vendors: d.vendors.map((x) =>
        x.id === v.id
          ? { ...x, aiKnowledge: [...(x.aiKnowledge ?? []), ...fresh.map((q) => ({ id: uid("k"), q, a: "", at: now(), source: "client" as const }))].slice(-80) }
          : x,
      ),
    }));
  }
}

/** DEMO: vendor answers automatically so a solo presenter sees a live chat */
export async function sendAutoReply(conversationId: string, text: string) {
  if (!demoFeature("vendorAutoReply")) return;
  const db = getDB();
  const c = db.conversations.find((x) => x.id === conversationId);
  const v = c && db.vendors.find((x) => x.id === c.vendorId);
  if (!c || !v) return;
  pushMessage({ id: uid("m"), conversationId, senderId: v.ownerId, text, createdAt: now() });
}

export async function markRead(conversationId: string) {
  const actorId = currentActor().id;
  const ts = now();
  if (remote.dealsOnServer(actorId) && remote.isServerId(conversationId)) void remote.markReadOnServer(conversationId);
  update((d) => ({
    ...d,
    conversations: d.conversations.map((c) =>
      c.id === conversationId ? { ...c, readAt: { ...c.readAt, [actorId]: ts } } : c,
    ),
  }));
}
