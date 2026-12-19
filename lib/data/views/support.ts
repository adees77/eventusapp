"use client";

/** Chats with the support team: the user's own thread, and the panel's list of every thread. */
import { useEffect } from "react";
import { pullConversationAdmin, pullSupport, pullSupportAdmin, supportAdminOnServer, supportOnServer } from "../remote/support";
import { useDB } from "../store";
import type { DB, Role, SupportMessage } from "../types";

const sorted = (xs: SupportMessage[]) => [...xs].sort((a, b) => a.createdAt.localeCompare(b.createdAt));

export const selectSupportThread = (db: DB, userId: string) => sorted((db.supportMessages ?? []).filter((m) => m.userId === userId));
export const useSupportThread = (userId: string) => useDB((db) => selectSupportThread(db, userId));

/** Answers from support the user has not opened yet */
export const selectSupportUnread = (db: DB, userId: string) => (db.supportMessages ?? []).filter((m) => m.userId === userId && m.fromSupport && !m.readAt).length;
export const useSupportUnread = (userId: string) => useDB((db) => selectSupportUnread(db, userId));

export interface SupportThreadView {
  userId: string;
  name: string;
  role?: Role;
  email?: string;
  last: SupportMessage;
  /** the user's messages the panel has not read */
  unread: number;
}

/** Every thread, the newest first (the panel's «Сообщения») */
export function selectSupportInbox(db: DB): SupportThreadView[] {
  const by = new Map<string, SupportMessage[]>();
  for (const m of db.supportMessages ?? []) by.set(m.userId, [...(by.get(m.userId) ?? []), m]);
  return [...by.entries()]
    .map(([userId, ms]) => {
      const u = db.users.find((x) => x.id === userId);
      const vendor = u?.role === "vendor" ? db.vendors.find((v) => v.ownerId === userId) : undefined;
      const list = sorted(ms);
      return {
        userId,
        name: vendor ? `${vendor.name}${u?.name ? ` · ${u.name}` : ""}` : u?.name || u?.email || "—",
        role: u?.role,
        email: u?.email,
        last: list[list.length - 1],
        unread: list.filter((m) => !m.fromSupport && !m.readAt).length,
      };
    })
    .sort((a, b) => b.last.createdAt.localeCompare(a.last.createdAt));
}
const EMPTY: SupportThreadView[] = [];
export const useSupportInbox = () => useDB((db) => ((db.supportMessages ?? []).length ? selectSupportInbox(db) : EMPTY));
export const useSupportAdminUnread = () => useDB((db) => new Set((db.supportMessages ?? []).filter((m) => !m.fromSupport && !m.readAt).map((m) => m.userId)).size);

/** Live accounts: the thread comes from the server — often while it is open, now and then elsewhere */
export function useSupportSync(userId: string | null | undefined, open: boolean) {
  useEffect(() => {
    if (!userId || !supportOnServer(userId)) return;
    const pull = () => void pullSupport(userId).catch((e) => console.warn("[support] sync", e));
    pull();
    const timer = setInterval(() => document.visibilityState === "visible" && pull(), open ? 5_000 : 60_000);
    return () => clearInterval(timer);
  }, [userId, open]);
}

/** The panel: every thread from the server, often while a thread is open */
export function useSupportAdminSync(enabled: boolean, open: boolean) {
  useEffect(() => {
    if (!enabled || !supportAdminOnServer()) return;
    const pull = () => void pullSupportAdmin().catch((e) => console.warn("[support] admin sync", e));
    pull();
    const timer = setInterval(() => document.visibilityState === "visible" && pull(), open ? 5_000 : 30_000);
    return () => clearInterval(timer);
  }, [enabled, open]);
}

/** A client↔vendor chat as the panel reads it: who is who, and the messages in order */
export function selectAdminChat(db: DB, id: string) {
  const c = db.conversations.find((x) => x.id === id);
  const vendor = c ? db.vendors.find((v) => v.id === c.vendorId) : undefined;
  const client = c ? db.users.find((u) => u.id === c.clientId) : undefined;
  const name = (uid: string) =>
    uid === vendor?.ownerId ? (vendor?.name ?? "") : uid === client?.id ? (client?.name ?? "") : (db.users.find((u) => u.id === uid)?.name ?? "");
  return {
    vendorName: vendor?.name ?? "—",
    clientName: client?.name || "—",
    clientId: client?.id,
    messages: db.messages
      .filter((m) => m.conversationId === id)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
      .map((m) => ({ ...m, author: name(m.senderId) })),
  };
}
export const useAdminChat = (id: string) => useDB((db) => selectAdminChat(db, id));

/** The panel's live data has no client↔vendor messages: read the one chat that is open */
export function useAdminChatSync(id: string) {
  useEffect(() => {
    if (supportAdminOnServer()) void pullConversationAdmin(id).catch((e) => console.warn("[admin] chat", e));
  }, [id]);
}
