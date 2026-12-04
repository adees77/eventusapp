"use client";

/**
 * Bookings, chats and notifications on the server (Supabase) for live accounts. The server functions
 * (create_booking, request_booking, set_booking_status, ensure_conversation, mark_read …) and triggers
 * (system messages, notifications) do the work; this module calls them and keeps the local store —
 * which the screens read — in step: after every write and on a timer while the app is open.
 */
import { getMode } from "@/lib/demo/mode";
import type { Database } from "@/lib/supabase/database.types";
import { isSupabaseConfigured, supabase } from "@/lib/supabase/client";
import { useDataStore } from "../store";
import type { AppNotification, Booking, Conversation, EscrowState, Message, NotificationKind, Role, User } from "../types";
import { isServerId } from "./invitations";
export { isServerId };
import { ltext } from "./catalog";

type Tables = Database["public"]["Tables"];
type BookingRow = Tables["bookings"]["Row"] & { requested_at?: string | null };
type ConversationRow = Tables["conversations"]["Row"] & { vendors?: { owner_id: string } | null };
type MessageRow = Tables["messages"]["Row"];
type NotificationRow = Tables["notifications"]["Row"];

/** The signed-in live account's deals and chats live on the server */
export const dealsOnServer = (userId: string) => isSupabaseConfigured() && getMode() === "live" && isServerId(userId);

// ── Mapping ───────────────────────────────────────────────────

const opt = (v: string | null | undefined) => v ?? undefined;

export const bookingFromRow = (b: BookingRow): Booking => ({
  id: b.id,
  offerId: b.offer_id,
  vendorId: b.vendor_id,
  clientId: b.client_id,
  eventId: opt(b.event_id),
  date: b.date,
  qty: b.qty,
  total: b.total,
  prepayAmount: b.prepay_amount,
  status: b.status,
  paymentRef: opt(b.payment_ref),
  note: opt(b.note),
  createdAt: b.created_at,
  requestedAt: opt(b.requested_at),
  ...(b.escrow_state !== "none" && {
    escrow: {
      state: b.escrow_state as EscrowState,
      amount: b.escrow_amount,
      heldAt: opt(b.held_at),
      clientConfirmedAt: opt(b.client_confirmed_at),
      vendorConfirmedAt: opt(b.vendor_confirmed_at),
      releasedAt: opt(b.released_at),
      refundedAt: opt(b.refunded_at),
      ...(b.dispute_opened_at && {
        dispute: {
          by: b.dispute_by ?? "",
          reason: b.dispute_reason ?? "",
          openedAt: b.dispute_opened_at,
          resolution: opt(b.dispute_resolution) as "release" | "refund" | undefined,
          resolvedAt: opt(b.dispute_resolved_at),
        },
      }),
    },
  }),
});

export const conversationFromRow = (c: ConversationRow): Conversation => {
  const readAt: Record<string, string> = {};
  if (c.client_read_at) readAt[c.client_id] = c.client_read_at;
  const owner = c.vendors?.owner_id;
  if (owner && c.vendor_read_at) readAt[owner] = c.vendor_read_at;
  return { id: c.id, clientId: c.client_id, vendorId: c.vendor_id, bookingId: opt(c.booking_id), createdAt: c.created_at, updatedAt: c.updated_at, readAt };
};

export const messageFromRow = (m: MessageRow): Message => ({
  id: m.id,
  conversationId: m.conversation_id,
  senderId: m.sender_id ?? "system",
  text: m.text,
  createdAt: m.created_at,
  ...(m.system && { system: true }),
  ...(m.ai && { ai: true }),
  ...(m.offer_ids?.length && { offerIds: m.offer_ids }),
});

export const notificationFromRow = (n: NotificationRow): AppNotification => ({
  id: n.id,
  userId: n.user_id,
  kind: n.kind as NotificationKind,
  text: ltext(n.text),
  href: opt(n.href),
  read: n.read,
  createdAt: n.created_at,
});

// ── Pull ──────────────────────────────────────────────────────

let pulling: Promise<void> | null = null;
let again = false;

/** Loads the account's bookings, chats (with messages), notifications and the other sides' names */
export function pullDeals(me: string): Promise<void> {
  if (!dealsOnServer(me)) return Promise.resolve();
  if (pulling) {
    again = true; // a write happened during the pull: look once more right after
    return pulling;
  }
  pulling = doPull(me).finally(() => {
    pulling = null;
    if (again) {
      again = false;
      void pullDeals(me).catch(() => {});
    }
  });
  return pulling;
}

async function doPull(me: string) {
  const db = supabase();
  const [bookings, convs, notes] = await Promise.all([
    db.from("bookings").select("*").order("created_at", { ascending: false }).limit(1000),
    db.from("conversations").select("*, vendors(owner_id)").order("updated_at", { ascending: false }).limit(500),
    db.from("notifications").select("*").eq("user_id", me).order("created_at", { ascending: false }).limit(200),
  ]);
  const err = bookings.error ?? convs.error ?? notes.error;
  if (err) throw new Error(`deals pull: ${err.message}`);
  const cs = (convs.data as ConversationRow[]).map(conversationFromRow);
  const ids = cs.map((c) => c.id);
  const messages: Message[] = [];
  if (ids.length) {
    const { data, error } = await db.from("messages").select("*").in("conversation_id", ids).order("created_at").limit(5000);
    if (error) throw new Error(`messages pull: ${error.message}`);
    messages.push(...(data ?? []).map(messageFromRow));
  }
  const bs = (bookings.data as BookingRow[]).map(bookingFromRow);
  const owners = (convs.data as ConversationRow[]).map((c) => c.vendors?.owner_id).filter((x): x is string => !!x);
  const people = [...new Set([...cs.map((c) => c.clientId), ...owners, ...bs.map((b) => b.clientId)])].filter((id) => id !== me);
  const cards: User[] = [];
  if (people.length) {
    const { data } = await db.rpc("profile_cards", { p_ids: people });
    for (const p of data ?? []) cards.push({ id: p.id, name: p.name, avatar: p.avatar ?? undefined, role: p.role as Role });
  }

  useDataStore.getState().update((d) => {
    const keepLocal = <T extends { id: string }>(xs: T[]) => xs.filter((x) => !isServerId(x.id));
    const known = new Set(d.users.map((u) => u.id));
    return {
      ...d,
      bookings: [...bs, ...keepLocal(d.bookings)],
      conversations: [...cs, ...keepLocal(d.conversations)],
      messages: [...messages, ...keepLocal(d.messages)],
      notifications: [...(notes.data ?? []).map(notificationFromRow), ...d.notifications.filter((n) => n.userId !== me || !isServerId(n.id))].slice(0, 300),
      users: [
        ...d.users.map((u) => {
          const c = cards.find((x) => x.id === u.id);
          return c ? { ...u, name: c.name || u.name, avatar: c.avatar ?? u.avatar, role: c.role } : u;
        }),
        ...cards.filter((c) => !known.has(c.id)),
      ],
    };
  });
}

// ── Writes ────────────────────────────────────────────────────

export class ServerAvailabilityError extends Error {
  constructor(public free: number) {
    super("Not enough units available");
  }
}

export async function createBookingOnServer(me: string, input: { offerId: string; date: string; qty: number; eventId?: string; note?: string }): Promise<Booking> {
  const { data, error } = await supabase().rpc("create_booking", {
    p_offer: input.offerId,
    p_date: input.date,
    p_qty: input.qty,
    p_event: isServerId(input.eventId) ? input.eventId : undefined,
    p_note: input.note,
  });
  if (error) {
    if (error.hint === "availability") {
      let free = 0;
      try {
        free = Number((JSON.parse(error.details ?? "{}") as { free?: number }).free) || 0;
      } catch {
        /* keep 0 */
      }
      throw new ServerAvailabilityError(free);
    }
    throw new Error(`booking: ${error.message}`);
  }
  const b = bookingFromRow(data as BookingRow);
  useDataStore.getState().update((d) => ({ ...d, bookings: [b, ...d.bookings.filter((x) => x.id !== b.id)] }));
  return b;
}

async function rpcThenPull(me: string, call: PromiseLike<{ error: { message: string } | null }>, what: string) {
  const { error } = await call;
  if (error) throw new Error(`${what}: ${error.message}`);
  await pullDeals(me);
}

export async function requestBookingOnServer(me: string, bookingId: string): Promise<string> {
  const { data, error } = await supabase().rpc("request_booking" as never, { p_booking: bookingId } as never);
  if (error) throw new Error(`request: ${(error as { message: string }).message}`);
  await pullDeals(me);
  return String(data);
}

export const setBookingStatusOnServer = (me: string, bookingId: string, status: Booking["status"]) =>
  rpcThenPull(me, supabase().rpc("set_booking_status", { p_booking: bookingId, p_status: status }), "status");
export const confirmDealOnServer = (me: string, bookingId: string) => rpcThenPull(me, supabase().rpc("confirm_deal", { p_booking: bookingId }), "confirm");
export const unconfirmDealOnServer = (me: string, bookingId: string) => rpcThenPull(me, supabase().rpc("unconfirm_deal", { p_booking: bookingId }), "unconfirm");
export const cancelDealOnServer = (me: string, bookingId: string) => rpcThenPull(me, supabase().rpc("cancel_deal", { p_booking: bookingId }), "cancel");
export const openDisputeOnServer = (me: string, bookingId: string, reason: string) =>
  rpcThenPull(me, supabase().rpc("open_dispute", { p_booking: bookingId, p_reason: reason }), "dispute");

export async function ensureConversationOnServer(me: string, vendorId: string, bookingId?: string): Promise<string> {
  const { data, error } = await supabase().rpc("ensure_conversation", { p_vendor: vendorId, p_booking: isServerId(bookingId) ? bookingId : undefined });
  if (error) throw new Error(`conversation: ${error.message}`);
  await pullDeals(me);
  return String(data);
}

export async function sendMessageOnServer(me: string, conversationId: string, text: string): Promise<Message> {
  const { data, error } = await supabase().from("messages").insert({ conversation_id: conversationId, sender_id: me, text }).select().single();
  if (error) throw new Error(`message: ${error.message}`);
  const m = messageFromRow(data);
  useDataStore.getState().update((d) => ({
    ...d,
    messages: [...d.messages.filter((x) => x.id !== m.id), m],
    conversations: d.conversations.map((c) => (c.id === conversationId ? { ...c, updatedAt: m.createdAt, readAt: { ...c.readAt, [me]: m.createdAt } } : c)),
  }));
  return m;
}

export async function markReadOnServer(conversationId: string) {
  const { error } = await supabase().rpc("mark_read", { p_conversation: conversationId });
  if (error) console.warn("[deals] read", error.message);
}

export async function markNotificationsReadOnServer(me: string, ids?: string[]) {
  let q = supabase().from("notifications").update({ read: true }).eq("user_id", me).eq("read", false);
  const server = ids?.filter(isServerId);
  if (ids) {
    if (!server?.length) return;
    q = q.in("id", server);
  }
  const { error } = await q;
  if (error) console.warn("[deals] notifications", error.message);
}

