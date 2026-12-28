"use client";

/** Chats with the support team: a user writes in their own thread, the panel's admin answers. */
import { assert, can } from "../policies";
import { getDB } from "../store";
import * as remote from "../remote/support";
import { currentActor, now, uid, update } from "./_core";

const clean = (text: string) => text.trim().slice(0, 4000);

export async function sendSupportMessage(text: string, replyTo?: string) {
  const actor = currentActor();
  assert(can.writeSupport(actor), "writeSupport");
  const body = clean(text);
  if (!body) return;
  if (replyTo) {
    assert((getDB().supportMessages ?? []).some((m) =>
      m.id === replyTo && m.userId === actor.id && m.fromSupport && !!m.broadcastId), "replyToBroadcast");
  }
  if (remote.supportOnServer(actor.id)) return remote.sendSupportOnServer(actor.id, body, replyTo);
  update((d) => ({ ...d, supportMessages: [...(d.supportMessages ?? []), { id: uid("sm"), userId: actor.id, fromSupport: false, text: body, replyTo, createdAt: now() }] }));
}

/** The admin answers a user's thread (and so has read it) */
export async function replySupport(userId: string, text: string) {
  const actor = currentActor();
  assert(can.answerSupport(actor), "answerSupport");
  const body = clean(text);
  if (!body) return;
  if (remote.supportAdminOnServer()) return remote.adminSupportAct("reply", userId, body);
  const at = now();
  update((d) => ({
    ...d,
    supportMessages: [
      ...(d.supportMessages ?? []).map((m) => (m.userId === userId && !m.fromSupport && !m.readAt ? { ...m, readAt: at } : m)),
      { id: uid("sm"), userId, fromSupport: true, text: body, createdAt: at },
    ],
  }));
}

/**
 * Marks the other side's messages in a thread read: the user reads support's answers in their own
 * thread, the admin reads the user's messages in `userId`'s thread.
 */
export async function markSupportRead(userId?: string) {
  const actor = currentActor();
  const admin = can.answerSupport(actor);
  const thread = admin ? userId : actor.id;
  if (!thread || (!admin && !can.writeSupport(actor))) return;
  const unread = (getDB().supportMessages ?? []).some((m) => m.userId === thread && m.fromSupport !== admin && !m.readAt);
  if (!unread) return;
  if (admin && remote.supportAdminOnServer()) return remote.adminSupportAct("read", thread);
  if (!admin && remote.supportOnServer(actor.id)) await remote.markSupportReadOnServer();
  const at = now();
  update((d) => ({
    ...d,
    supportMessages: (d.supportMessages ?? []).map((m) => (m.userId === thread && m.fromSupport !== admin && !m.readAt ? { ...m, readAt: at } : m)),
  }));
}
