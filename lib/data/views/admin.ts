"use client";

/** Admin panel views (/admin/*). Supabase: admin-only queries / RPCs behind is_admin(). */
import { eachWeekOfInterval, endOfWeek, subWeeks } from "date-fns";
import { likeCount } from "../feed";
import { useDB } from "../store";
import type { DB, EscrowState, Review, Role, TransactionKind, User } from "../types";
import { bookingView, nameOf, vendorNameOf } from "./_shared";

// ── Overview ──────────────────────────────────────────────────

export function selectAdminOverview(db: DB, now = new Date()) {
  const sum = (k: TransactionKind) => db.transactions.filter((x) => x.kind === k).reduce((s, x) => s + x.amount, 0);
  const weeks = eachWeekOfInterval({ start: subWeeks(now, 11), end: now }, { weekStartsOn: 1 }).map((start) => {
    const end = endOfWeek(start, { weekStartsOn: 1 });
    const inWeek = (iso?: string) => !!iso && new Date(iso) >= start && new Date(iso) <= end;
    return {
      start,
      end,
      gmv: db.transactions.filter((x) => x.kind === "hold" && inWeek(x.createdAt)).reduce((s, x) => s + x.amount, 0),
      users: db.users.filter((u) => inWeek(u.createdAt)).length,
    };
  });
  const top = db.vendors
    .map((v) => ({ v, value: db.transactions.filter((x) => x.vendorId === v.id && x.kind === "hold").reduce((s, x) => s + x.amount, 0) }))
    .filter((x) => x.value > 0)
    .sort((a, b) => b.value - a.value)
    .slice(0, 6);
  return {
    revenue: sum("fee"),
    gmv: db.bookings.filter((b) => b.status !== "cancelled" && b.escrow).reduce((s, b) => s + b.total, 0),
    held: db.bookings
      .filter((b) => b.escrow?.state === "held" || b.escrow?.state === "disputed")
      .reduce((s, b) => s + (b.escrow?.amount ?? 0), 0),
    disputes: db.bookings.filter((b) => b.escrow?.state === "disputed"),
    clients: db.users.filter((u) => u.role === "client").length,
    vendors: db.vendors.length,
    feePercent: db.settings.feePercent,
    weeks,
    top,
  };
}
export const useAdminOverview = () => useDB((db) => selectAdminOverview(db));

/** Badge counters in the admin nav */
export const selectAdminCounters = (db: DB) => ({
  disputes: db.bookings.filter((b) => b.escrow?.state === "disputed").length,
  waiting: db.vendors.filter((v) => v.verification?.state === "pending").length,
  complaints: new Set(db.complaints.filter((c) => c.status === "open").map((c) => c.targetId)).size,
});
export const useAdminCounters = () => useDB(selectAdminCounters);

// ── Bookings & disputes ───────────────────────────────────────

export function selectAdminBookings(db: DB, q: string) {
  const needle = q.trim().toLowerCase();
  const rows = db.bookings
    .map((b) => bookingView(db, b))
    .filter((r) => !needle || `${r.vendorName} ${r.clientName} ${r.booking.id}`.toLowerCase().includes(needle))
    .sort((a, b) => b.booking.createdAt.localeCompare(a.booking.createdAt));
  return { rows, total: db.bookings.length };
}
export const useAdminBookings = (q: string) => useDB((db) => selectAdminBookings(db, q));

const ESCROW_STATES: EscrowState[] = ["none", "held", "released", "refunded", "disputed"];

export function selectDisputes(db: DB, filter: EscrowState | "all") {
  const opened = (b: DB["bookings"][number]) => b.escrow?.dispute?.openedAt ?? b.escrow?.heldAt ?? "";
  const rows = db.bookings
    .filter((b) => b.escrow && (filter === "all" || b.escrow.state === filter))
    .sort((a, b) => opened(b).localeCompare(opened(a)))
    .map((b) => ({ ...bookingView(db, b), disputeByName: nameOf(db, b.escrow?.dispute?.by) }));
  const counts = Object.fromEntries(ESCROW_STATES.map((s) => [s, db.bookings.filter((b) => b.escrow?.state === s).length])) as Record<
    EscrowState,
    number
  >;
  return { rows, counts };
}
export const useDisputes = (filter: EscrowState | "all") => useDB((db) => selectDisputes(db, filter));

// ── Money ─────────────────────────────────────────────────────

export function selectAdminFinance(db: DB, kind: TransactionKind | "all") {
  const totals = (k: TransactionKind) => db.transactions.filter((x) => x.kind === k).reduce((s, x) => s + x.amount, 0);
  const rows = db.transactions
    .filter((x) => kind === "all" || x.kind === kind)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map((x) => ({ tx: x, vendorName: vendorNameOf(db, x.vendorId), clientName: nameOf(db, x.clientId) }));
  const sums = Object.fromEntries((["hold", "release", "fee", "refund", "payout"] as TransactionKind[]).map((k) => [k, totals(k)])) as Record<
    TransactionKind,
    number
  >;
  return { rows, sums };
}
export const useAdminFinance = (kind: TransactionKind | "all") => useDB((db) => selectAdminFinance(db, kind));

// ── Content & users ───────────────────────────────────────────

export type ReviewFilter = "low" | "all" | "hidden";

export function selectAdminReviews(db: DB, f: ReviewFilter) {
  const low = db.settings.lowRatingThreshold ?? 3;
  const match = (r: Review) => (f === "low" ? r.rating <= low : f === "hidden" ? !!r.hidden : true);
  return {
    rows: db.reviews
      .filter(match)
      .sort((a, b) => b.date.localeCompare(a.date))
      .slice(0, 80)
      .map((r) => ({ review: r, vendorName: vendorNameOf(db, r.vendorId) })),
    lowCount: db.reviews.filter((r) => r.rating <= low).length,
    hiddenCount: db.reviews.filter((r) => r.hidden).length,
  };
}
export const useAdminReviews = (f: ReviewFilter) => useDB((db) => selectAdminReviews(db, f));

export type AdminUserSort = "recent" | "created";

function effectiveLastActive(db: DB, u: User): string | undefined {
  const vendorIds = new Set(db.vendors.filter((v) => v.ownerId === u.id).map((v) => v.id));
  const candidates: (string | undefined)[] = [u.lastActiveAt, u.onboardedAt, u.createdAt];
  for (const b of db.bookings) {
    if (b.clientId === u.id || vendorIds.has(b.vendorId)) candidates.push(b.createdAt);
  }
  for (const r of db.reviews) {
    if (r.authorId === u.id) candidates.push(r.date);
  }
  for (const p of db.posts) {
    if (vendorIds.has(p.vendorId)) candidates.push(p.createdAt);
  }
  for (const c of db.conversations) {
    if (c.clientId === u.id || vendorIds.has(c.vendorId)) candidates.push(c.updatedAt);
  }
  let best: string | undefined;
  for (const ts of candidates) {
    if (ts && (!best || ts > best)) best = ts;
  }
  return best;
}

export type AdminPushFilter = "all" | "enabled" | "disabled";

export function selectAdminUsers(db: DB, q: string, role: Role | "all", sort: AdminUserSort = "recent", push: AdminPushFilter = "all") {
  const needle = q.trim().toLowerCase();
  const match = (u: User) =>
    (role === "all" || u.role === role) &&
    (push === "all" || (u.role !== "admin" && u.pushSubscribed === (push === "enabled"))) &&
    (!needle || `${u.name} ${u.email ?? ""}`.toLowerCase().includes(needle));
  const enriched = db.users.filter(match).map((u) => ({
    user: u,
    bookings: db.bookings.filter((b) => b.clientId === u.id).length,
    lastActiveAt: effectiveLastActive(db, u),
  }));
  enriched.sort((a, b) =>
    sort === "recent"
      ? (b.lastActiveAt ?? "").localeCompare(a.lastActiveAt ?? "")
      : (b.user.createdAt ?? "").localeCompare(a.user.createdAt ?? ""),
  );
  return {
    rows: enriched,
    total: db.users.length,
  };
}
export const useAdminUsers = (q: string, role: Role | "all", sort: AdminUserSort, push: AdminPushFilter) =>
  useDB((db) => selectAdminUsers(db, q, role, sort, push));

export type UserActivityKind = "booking" | "review" | "post" | "message" | "online" | "signup";

export interface UserActivityItem {
  id: string;
  userId: string;
  userName: string;
  kind: UserActivityKind;
  targetName?: string;
  at: string;
}

export function selectRecentUserActivity(db: DB, limit = 12): UserActivityItem[] {
  const items: UserActivityItem[] = [];
  const vendorById = new Map(db.vendors.map((v) => [v.id, v]));

  for (const b of db.bookings) {
    items.push({
      id: `b:${b.id}`,
      userId: b.clientId,
      userName: nameOf(db, b.clientId),
      kind: "booking",
      targetName: vendorNameOf(db, b.vendorId),
      at: b.createdAt,
    });
  }
  for (const r of db.reviews) {
    items.push({
      id: `r:${r.id}`,
      userId: r.authorId ?? "",
      userName: r.author || nameOf(db, r.authorId),
      kind: "review",
      targetName: vendorNameOf(db, r.vendorId),
      at: r.date,
    });
  }
  for (const p of db.posts) {
    const v = vendorById.get(p.vendorId);
    if (!v) continue;
    items.push({
      id: `p:${p.id}`,
      userId: v.ownerId,
      userName: nameOf(db, v.ownerId),
      kind: "post",
      targetName: v.name,
      at: p.createdAt,
    });
  }
  for (const c of db.conversations) {
    items.push({
      id: `c:${c.id}`,
      userId: c.clientId,
      userName: nameOf(db, c.clientId),
      kind: "message",
      targetName: vendorNameOf(db, c.vendorId),
      at: c.updatedAt,
    });
  }
  for (const u of db.users) {
    if (u.lastActiveAt) {
      items.push({
        id: `u-on:${u.id}`,
        userId: u.id,
        userName: u.name || u.email || u.id,
        kind: "online",
        at: u.lastActiveAt,
      });
    } else if (u.createdAt) {
      items.push({
        id: `u-in:${u.id}`,
        userId: u.id,
        userName: u.name || u.email || u.id,
        kind: "signup",
        at: u.createdAt,
      });
    }
  }

  return items.sort((a, b) => b.at.localeCompare(a.at)).slice(0, limit);
}
export const useRecentUserActivity = (limit = 12) => useDB((db) => selectRecentUserActivity(db, limit));

function blockedVendorIds(db: Pick<DB, "users" | "vendors">) {
  const blockedOwners = new Set(db.users.filter((u) => u.blocked).map((u) => u.id));
  return new Set(db.vendors.filter((v) => blockedOwners.has(v.ownerId)).map((v) => v.id));
}

export function selectAdminPosts(db: DB, f: "recent" | "hidden" | "promoted") {
  const blocked = blockedVendorIds(db);
  const posts = db.posts.filter((p) => !blocked.has(p.vendorId));
  return {
    rows: posts
      .filter((p) => (f === "hidden" ? p.hidden : f === "promoted" ? p.promoted : true))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, 60)
      .map((p) => ({ post: p, vendorName: vendorNameOf(db, p.vendorId), likes: likeCount(db, p) })),
    total: posts.length,
    hiddenCount: posts.filter((p) => p.hidden).length,
    promotedCount: posts.filter((p) => p.promoted).length,
  };
}
export const useAdminPosts = (f: "recent" | "hidden" | "promoted") => useDB((db) => selectAdminPosts(db, f));

// ── Vendors ───────────────────────────────────────────────────

export type AdminVendorFilter = "all" | "unverified" | "hidden" | "blocked";

export function selectAdminVendors(db: DB, q: string, f: AdminVendorFilter) {
  const needle = q.trim().toLowerCase();
  const blocked = blockedVendorIds(db);
  const available = db.vendors.filter((v) => !blocked.has(v.id));
  const vendors = f === "blocked" ? db.vendors.filter((v) => blocked.has(v.id)) : available;
  return {
    rows: vendors
      .filter((v) => !needle || `${v.name} ${v.slug}`.toLowerCase().includes(needle))
      .filter((v) => {
        if (f === "unverified") return !v.verified;
        if (f === "hidden") return v.hidden;
        return true;
      })
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((v) => ({
        vendor: v,
        blocked: blocked.has(v.id),
        activeOffers: db.offers.filter((o) => o.vendorId === v.id && o.active).length,
      })),
    total: available.length,
    unverified: available.filter((v) => !v.verified).length,
    hidden: available.filter((v) => v.hidden).length,
    blocked: blocked.size,
  };
}
export const useAdminVendors = (q: string, f: AdminVendorFilter) => useDB((db) => selectAdminVendors(db, q, f));

/** Directions vendors wrote in their own words, most frequent first (case-insensitive) */
export function selectSuggestedDirections(db: Pick<DB, "vendors">) {
  const counts = new Map<string, { name: string; count: number }>();
  for (const v of db.vendors) {
    for (const d of v.customDirections ?? []) {
      const key = d.toLowerCase();
      const cur = counts.get(key);
      if (cur) cur.count++;
      else counts.set(key, { name: d, count: 1 });
    }
  }
  return [...counts.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}
export const useSuggestedDirections = () => useDB(selectSuggestedDirections);
