"use client";

/** Vendor profile, offers, availability blocks, favorites and view stats; admin-created vendors. */
import { assert, can } from "../policies";
import { getDB } from "../store";
import type { CategoryId, LText, Offer, Vendor } from "../types";
import { currentActor, now, uid, update } from "./_core";
import { DEFAULT_PREPAY_PERCENT } from "../seed/moderation";
import { catalogOnServer, deleteOfferOnServer, editVendorKnowledgeOnServer, pushBlock, pushOffer, scheduleVendorPush, trackViewOnServer } from "../remote/catalog";
import { isServerId } from "../remote/invitations";
import { adminAct, adminOnServer } from "../remote/admin";
import * as social from "../remote/social";

// ── Favorites & stats ─────────────────────────────────────────

export async function toggleFavorite(vendorId: string) {
  const actor = currentActor();
  assert(can.favorite(actor), "favorite");
  const had = getDB().favorites.some((f) => f.userId === actor.id && f.vendorId === vendorId);
  if (catalogOnServer() && isServerId(actor.id) && isServerId(vendorId)) await social.setFavoriteOnServer(actor.id, vendorId, !had);
  update((db) => {
    const has = db.favorites.some((f) => f.userId === actor.id && f.vendorId === vendorId);
    return {
      ...db,
      favorites: has
        ? db.favorites.filter((f) => !(f.userId === actor.id && f.vendorId === vendorId))
        : [...db.favorites, { userId: actor.id, vendorId }],
    };
  });
}

export async function trackView(vendorId: string) {
  if (catalogOnServer() && isServerId(vendorId)) void trackViewOnServer(vendorId);
  update((db) => ({
    ...db,
    stats: db.stats.map((s) => (s.vendorId === vendorId ? { ...s, views: s.views + 1 } : s)),
  }));
}


// ── Vendor self-service ───────────────────────────────────────

/** Directions in the vendor's own words: trimmed, case-insensitively unique, at most 20 */
export function cleanDirections(list: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of list) {
    const d = raw.replace(/\s+/g, " ").trim().slice(0, 40);
    const key = d.toLowerCase();
    if (d.length < 2 || seen.has(key)) continue;
    seen.add(key);
    out.push(d);
  }
  return out.slice(0, 20);
}

/** Social links: https only, a bare @handle becomes the network's address */
export function cleanSocials(socials: NonNullable<Vendor["socials"]>): NonNullable<Vendor["socials"]> {
  const base: Record<string, string> = {
    instagram: "https://instagram.com/",
    telegram: "https://t.me/",
    tiktok: "https://www.tiktok.com/@",
    youtube: "https://youtube.com/@",
    facebook: "https://facebook.com/",
  };
  const out: NonNullable<Vendor["socials"]> = {};
  for (const [k, raw] of Object.entries(socials) as [keyof NonNullable<Vendor["socials"]>, string | undefined][]) {
    const v = (raw ?? "").trim();
    if (!v) continue;
    if (k === "whatsapp") {
      const digits = v.replace(/[^\d]/g, "");
      if (digits.length >= 9) out.whatsapp = `https://wa.me/${digits}`;
      else if (/^https:\/\//.test(v)) out.whatsapp = v.slice(0, 200);
      continue;
    }
    if (/^https?:\/\//i.test(v)) {
      out[k] = v.replace(/^http:/i, "https:").slice(0, 200);
    } else if (k === "website") {
      out[k] = `https://${v.replace(/^\/+/, "")}`.slice(0, 200);
    } else if (base[k]) {
      out[k] = `${base[k]}${v.replace(/^@/, "").replace(/[^\w.\-]/g, "")}`.slice(0, 200);
    }
  }
  return out;
}

export async function updateVendor(vendorId: string, patch: Partial<Vendor>) {
  const actor = currentActor();
  const db = getDB();
  const v = db.vendors.find((x) => x.id === vendorId)!;
  assert(can.editVendor(actor, v), "editVendor");
  // Prepayment comes from platform settings. Moderation fields are admin-only.
  const { hidden, verified, promoted, prepayPercent, ownerId, id, verification, ...rest } = patch;
  void prepayPercent;
  void ownerId;
  void id;
  void verification;
  const safe: Partial<Vendor> = { ...rest };
  if (actor.role === "admin") {
    if (hidden !== undefined) safe.hidden = hidden;
    if (verified !== undefined) safe.verified = verified;
    if (promoted !== undefined) safe.promoted = promoted;
  }
  // the vendor's own lists stay tidy: no duplicates, the main category is not repeated among the extra ones
  if (safe.extraCategories) safe.extraCategories = [...new Set(safe.extraCategories)].filter((c) => c !== (safe.category ?? v.category)).slice(0, 10);
  if (safe.customDirections) safe.customDirections = cleanDirections(safe.customDirections);
  if (safe.socials) safe.socials = cleanSocials(safe.socials);
  // verifying by hand settles a pending request too, so the vendor leaves the verification queue
  const settle = actor.role === "admin" && verified !== undefined;
  if (actor.role === "admin" && adminOnServer() && isServerId(vendorId)) {
    const { name, category, city, tagline } = safe;
    return adminAct("vendor", { id: vendorId, hidden: safe.hidden, verified: safe.verified, promoted: safe.promoted, name, category, city, tagline });
  }
  update((d) => ({
    ...d,
    vendors: d.vendors.map((x) => (x.id === vendorId ? { ...x, ...safe, ...(settle && { verification: undefined }) } : x)),
  }));
  // the vendor's own profile is saved to the server (admin edits from the panel go through its server)
  if (catalogOnServer() && actor.role !== "admin") scheduleVendorPush(vendorId);
}

export async function upsertOffer(offer: Omit<Offer, "id"> & { id?: string }): Promise<string> {
  const actor = currentActor();
  const db = getDB();
  assert(can.editOffer(actor, db, offer), "editOffer");
  const id = offer.id ?? uid("o");
  const clean: Offer = {
    ...offer,
    id,
    price: Math.max(0, Math.round(offer.price)),
    totalUnits: Math.max(0, Math.round(offer.totalUnits)),
  };
  update((d) => ({
    ...d,
    offers: d.offers.some((o) => o.id === id) ? d.offers.map((o) => (o.id === id ? clean : o)) : [...d.offers, clean],
  }));
  if (catalogOnServer()) await pushOffer(id);
  return id;
}

export async function deleteOffer(offerId: string) {
  const actor = currentActor();
  const db = getDB();
  const o = db.offers.find((x) => x.id === offerId);
  if (!o) return;
  assert(can.editOffer(actor, db, o), "editOffer");
  // Keep history: offers with bookings are deactivated, not removed
  const hasBookings = db.bookings.some((b) => b.offerId === offerId);
  if (catalogOnServer() && !hasBookings) await deleteOfferOnServer(offerId);
  update((d) => ({
    ...d,
    offers: hasBookings
      ? d.offers.map((x) => (x.id === offerId ? { ...x, active: false } : x))
      : d.offers.filter((x) => x.id !== offerId),
  }));
  if (catalogOnServer() && hasBookings) await pushOffer(offerId);
}

export async function setBlockedUnits(offerId: string, date: string, units: number) {
  const actor = currentActor();
  const db = getDB();
  const offer = db.offers.find((o) => o.id === offerId)!;
  assert(can.editAvailability(actor, db, offer), "editAvailability");
  const clamped = Math.max(0, Math.min(offer.totalUnits, Math.round(units)));
  if (catalogOnServer()) await pushBlock(offerId, date, clamped);
  update((d) => {
    const rest = d.blocks.filter((b) => !(b.offerId === offerId && b.date === date));
    return { ...d, blocks: [...rest, { id: uid("bl"), offerId, date, units: clamped }] };
  });
}

// ── Admin ─────────────────────────────────────────────────────

export async function createVendor(
  input: { name: string; owner: string; category: CategoryId; city: string; tagline: LText; cover?: string },
): Promise<Vendor> {
  const actor = currentActor();
  assert(can.createVendor(actor), "createVendor");
  const slugBase =
    input.name
      .toLowerCase()
      .replace(/[^a-z0-9а-яё]+/gi, "-")
      .replace(/^-|-$/g, "") || "vendor";
  const slug = `${slugBase}-${Math.random().toString(36).slice(2, 6)}`;
  const ownerId = uid("u");
  const vendor: Vendor = {
    id: uid("v"),
    ownerId,
    slug,
    name: input.name.trim().slice(0, 80),
    category: input.category,
    city: input.city,
    tagline: input.tagline,
    description: { ru: "", en: "" },
    rating: 0,
    reviewsCount: 0,
    verified: false,
    hidden: false,
    prepayPercent: getDB().settings?.defaultPrepayPercent ?? DEFAULT_PREPAY_PERCENT,
    cover: input.cover ?? "",
    portfolio: input.cover ? [input.cover] : [],
    phone: "",
    yearsOnMarket: 0,
    responseMinutes: 30,
    createdAt: now(),
    specs: {},
    ordersBase: 0,
  };
  update((d) => ({
    ...d,
    users: [...d.users, { id: ownerId, role: "vendor", name: input.owner.trim().slice(0, 80) || input.name }],
    vendors: [...d.vendors, vendor],
    stats: [...d.stats, { vendorId: vendor.id, views: 0 }],
  }));
  return vendor;
}

// ── The vendor's AI assistant ─────────────────────────────────

/** Saves a client-style question with the vendor's answer; a pending question from clients gets its answer */
export async function saveVendorKnowledge(vendorId: string, question: string, answer: string) {
  const actor = currentActor();
  const v = getDB().vendors.find((x) => x.id === vendorId);
  assert(!!v && can.editVendor(actor, v), "editVendor");
  const q = question.replace(/\s+/g, " ").trim().slice(0, 300);
  const a = answer.trim().slice(0, 1000);
  if (q.length < 3 || !a) return;
  if (catalogOnServer() && isServerId(actor.id) && isServerId(vendorId)) return editVendorKnowledgeOnServer(vendorId, q, a, null);
  const list = [...(v.aiKnowledge ?? [])];
  const i = list.findIndex((k) => k.q.toLowerCase() === q.toLowerCase());
  if (i >= 0) list[i] = { ...list[i], a, at: now() };
  else list.push({ id: uid("k"), q, a, at: now(), source: "vendor" });
  await updateVendor(vendorId, { aiKnowledge: list.slice(-80) });
}

/** Forgets one saved answer or pending question */
export async function removeVendorKnowledge(vendorId: string, id: string) {
  const actor = currentActor();
  const v = getDB().vendors.find((x) => x.id === vendorId);
  assert(!!v && can.editVendor(actor, v), "editVendor");
  if (catalogOnServer() && isServerId(actor.id) && isServerId(vendorId)) return editVendorKnowledgeOnServer(vendorId, null, null, id);
  await updateVendor(vendorId, { aiKnowledge: (v.aiKnowledge ?? []).filter((k) => k.id !== id) });
}

/**
 * A direction the vendor named: a platform category when the name matches one (added to the extra
 * categories), otherwise the vendor's own direction, which the admin sees as a candidate category.
 */
export async function addVendorDirection(vendorId: string, name: string): Promise<{ added: string; category?: string }> {
  const actor = currentActor();
  const db = getDB();
  const v = db.vendors.find((x) => x.id === vendorId);
  assert(!!v && can.editVendor(actor, v), "editVendor");
  const clean = name.replace(/\s+/g, " ").trim().slice(0, 40);
  const key = clean.toLowerCase();
  const stem = key.slice(0, Math.max(4, key.length - 2));
  const cat = db.categories.find((c) => [c.name.ru, c.name.en, c.id].some((n) => n && (n.toLowerCase() === key || n.toLowerCase().startsWith(stem))));
  if (cat) {
    if (cat.id !== v.category && !(v.extraCategories ?? []).includes(cat.id)) {
      await updateVendor(vendorId, { extraCategories: [...(v.extraCategories ?? []), cat.id] });
    }
    return { added: cat.name.ru, category: cat.id };
  }
  await updateVendor(vendorId, { customDirections: [...(v.customDirections ?? []), clean] });
  return { added: clean };
}
