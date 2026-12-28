"use client";

/**
 * The admin panel on the real data (live mode): it has no Supabase session, so it reads everything
 * through its own server (GET /api/admin/data → admin_panel_snapshot) and acts through it
 * (POST /api/admin/act → admin_panel_act). The snapshot replaces the server's part of the store.
 */
import { getMode } from "@/lib/demo/mode";
import { isSupabaseConfigured } from "@/lib/supabase/client";
import { useDataStore } from "../store";
import type { Category, Conversation } from "../types";
import { ltext, offerFromRow, postFromRow, vendorFromRow } from "./catalog";
import { bookingFromRow } from "./deals";
import { isServerId } from "./invitations";
import { complaintFromRow, documentFromRow, reviewFromRow, settingsFromRow, transactionFromRow } from "./moderation";

type Row = Record<string, unknown>;

/** The panel works on the server's data (live mode with Supabase) */
export const adminOnServer = () => isSupabaseConfigured() && getMode() === "live";

export type AdminAction =
  | "vendor"
  | "post_hidden"
  | "post_promoted"
  | "review_hidden"
  | "review_document"
  | "decide_verification"
  | "resolve_complaint"
  | "resolve_dispute"
  | "settings"
  | "category_add"
  | "category_update"
  | "category_remove";

export interface AdminSnapshot {
  categories?: Row[];
  vendors: Row[];
  offers: Row[];
  posts: Row[];
  reviews: Row[];
  bookings: Row[];
  transactions: Row[];
  documents: Row[];
  complaints: Row[];
  conversations: Row[];
  settings: Row | null;
}

let pulling: Promise<void> | null = null;

export function pullAdminData(): Promise<void> {
  if (!adminOnServer()) return Promise.resolve();
  pulling ??= doPull().finally(() => (pulling = null));
  return pulling;
}

async function doPull() {
  const res = await fetch("/api/admin/data", { cache: "no-store", credentials: "same-origin" });
  if (!res.ok) throw new Error(`admin data: ${res.status}`);
  applySnapshot((await res.json()) as AdminSnapshot);
}

/** Server rows replace the server's part of each collection; local-only (demo-shaped) rows stay */
export function applySnapshot(s: AdminSnapshot) {
  const local = <T extends { id: string }>(xs: T[]) => xs.filter((x) => !isServerId(x.id));
  const conversations: Conversation[] = s.conversations.map((c) => ({
    id: String(c.id),
    clientId: String(c.client_id),
    vendorId: String(c.vendor_id),
    bookingId: (c.booking_id as string | null) ?? undefined,
    createdAt: String(c.created_at),
    updatedAt: String(c.updated_at),
    readAt: {},
  }));
  const categories: Category[] | null = s.categories?.length
    ? s.categories.map((c, idx) => ({
        id: String(c.id),
        name: ltext(c.name as never),
        icon: String(c.icon ?? "tag"),
        order: Number(c.order ?? c.sort_order ?? idx + 1),
      }))
    : null;
  useDataStore.getState().update((d) => ({
    ...d,
    ...(categories ? { categories } : {}),
    vendors: [...s.vendors.map((v) => vendorFromRow(v as never)), ...local(d.vendors)],
    offers: [...s.offers.map((o) => offerFromRow(o as never)), ...local(d.offers)],
    posts: [...s.posts.map((p) => postFromRow(p as never)), ...local(d.posts)],
    reviews: [...s.reviews.map(reviewFromRow), ...local(d.reviews)],
    bookings: [...s.bookings.map((b) => bookingFromRow(b as never)), ...local(d.bookings)],
    transactions: [...s.transactions.map(transactionFromRow), ...local(d.transactions)],
    documents: [...s.documents.map(documentFromRow), ...local(d.documents)],
    complaints: [...s.complaints.map(complaintFromRow), ...local(d.complaints)],
    conversations: [...conversations, ...d.conversations.filter((c) => !conversations.some((x) => x.id === c.id))],
    settings: s.settings ? { ...d.settings, ...settingsFromRow(s.settings) } : d.settings,
  }));
}

/** One moderation action on the server, then the panel's data is read again */
export async function adminAct(action: AdminAction, payload: Record<string, unknown>): Promise<void> {
  const res = await fetch("/api/admin/act", {
    method: "POST",
    headers: { "content-type": "application/json" },
    credentials: "same-origin",
    body: JSON.stringify({ action, payload }),
  });
  if (!res.ok) throw new Error(`admin action ${action}: ${res.status}`);
  await pullAdminData();
}
