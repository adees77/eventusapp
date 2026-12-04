"use client";

/** In-app notifications. `notify` writes for another user — on Supabase this becomes a DB trigger. */
import { dealsOnServer, markNotificationsReadOnServer } from "../remote/deals";
import type { AppNotification, LText, NotificationKind } from "../types";
import { currentActor, now, uid, update } from "./_core";

// ── Notifications ─────────────────────────────────────────────

export function notify(userId: string, kind: NotificationKind, text: LText, href?: string) {
  // never a server-shaped id: a pull of the server's notifications would take it for one of its own
  const n: AppNotification = { id: `n-${uid("n")}`, userId, kind, text, href, read: false, createdAt: now() };
  update((d) => ({ ...d, notifications: [n, ...d.notifications].slice(0, 300) }));
}

export async function markNotificationsRead(ids?: string[]) {
  const actor = currentActor();
  if (dealsOnServer(actor.id)) void markNotificationsReadOnServer(actor.id, ids);
  update((d) => ({
    ...d,
    notifications: d.notifications.map((n) => (n.userId === actor.id && (!ids || ids.includes(n.id)) ? { ...n, read: true } : n)),
  }));
}
