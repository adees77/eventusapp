"use client";

/**
 * The marketplace catalog on the server (Supabase) for live mode: vendors, offers and posts are read
 * from there — by guests too, the tables are public where not hidden — and merged into the local store,
 * which the screens and the assistant read. A vendor's own edits are written back (photos go to Storage
 * first, see media.ts). The demo keeps its local catalog.
 */
import { getMode } from "@/lib/demo/mode";
import type { Database, Json } from "@/lib/supabase/database.types";
import { isSupabaseConfigured, supabase } from "@/lib/supabase/client";
import { useSession } from "@/lib/session";
import { getDB, useDataStore } from "../store";
import type { AvailabilityBlock, Category, CategoryId, LText, Offer, Post, Vendor, VendorSpecs } from "../types";
import { isServerId } from "./invitations";
import { uploadPhoto, uploadPhotos } from "./media";
import { pullMyDocuments, pullSettings } from "./moderation";
import { pullSocial } from "./social";

type Tables = Database["public"]["Tables"];
type CategoryRow = Tables["categories"]["Row"];
type VendorRow = Tables["vendors"]["Row"];
type OfferRow = Tables["offers"]["Row"];
type PostRow = Tables["posts"]["Row"];

/** Live mode with Supabase: the catalog comes from the server */
export const catalogOnServer = () => isSupabaseConfigured() && getMode() === "live";

// ── Mapping ───────────────────────────────────────────────────

export const ltext = (j: Json | null | undefined): LText => {
  const o = (j ?? {}) as { ru?: string; en?: string };
  return { ru: o.ru ?? "", en: o.en || o.ru || "" };
};
const lt = (t: LText) => ({ ru: t.ru ?? "", en: t.en || t.ru || "" }) as unknown as Json;

export const categoryFromRow = (c: CategoryRow): Category => ({
  id: c.id as CategoryId,
  name: ltext(c.name),
  icon: c.icon,
  order: c.sort_order,
});

export const vendorFromRow = (v: VendorRow): Vendor => ({
  id: v.id,
  ownerId: v.owner_id,
  slug: v.slug,
  name: v.name,
  category: v.category as CategoryId,
  city: v.city,
  tagline: ltext(v.tagline),
  description: ltext(v.description),
  rating: Number(v.rating),
  reviewsCount: v.reviews_count,
  verified: v.verified,
  hidden: v.hidden,
  prepayPercent: v.prepay_percent,
  aiAssistant: v.ai_assistant,
  cover: v.cover,
  portfolio: v.portfolio,
  phone: v.phone,
  instagram: v.instagram ?? undefined,
  banner: v.banner || undefined,
  socials: (v.socials ?? {}) as Vendor["socials"],
  extraCategories: (v.extra_categories ?? []) as CategoryId[],
  customDirections: v.custom_directions ?? [],
  promoted: v.promoted || undefined,
  aiKnowledge: Array.isArray(v.ai_knowledge) ? (v.ai_knowledge as unknown as Vendor["aiKnowledge"]) : [],
  yearsOnMarket: v.years_on_market,
  responseMinutes: v.response_minutes,
  createdAt: v.created_at,
  specs: (v.specs ?? {}) as VendorSpecs,
  ordersBase: v.orders_base,
  ...(v.verification_state && {
    verification: {
      state: v.verification_state,
      requestedAt: v.verification_requested_at ?? v.created_at,
      note: v.verification_note ?? undefined,
      reviewedAt: v.verification_reviewed_at ?? undefined,
    },
  }),
});

export const offerFromRow = (o: OfferRow): Offer => ({
  id: o.id,
  vendorId: o.vendor_id,
  title: ltext(o.title),
  description: ltext(o.description),
  price: o.price,
  unit: ltext(o.unit),
  totalUnits: o.total_units,
  maxPerBooking: o.max_per_booking ?? undefined,
  capacity: o.capacity ?? undefined,
  photos: o.photos,
  premium: o.premium,
  active: o.active,
});

export const postFromRow = (p: PostRow): Post => ({
  id: p.id,
  vendorId: p.vendor_id,
  photos: p.photos,
  caption: ltext(p.caption),
  category: p.category as CategoryId,
  offerId: p.offer_id ?? undefined,
  baseLikes: p.base_likes,
  ratio: Number(p.ratio),
  hidden: p.hidden,
  promoted: p.promoted || undefined,
  createdAt: p.created_at,
});

/** What the owner may change on their vendor row (the rest is guarded by triggers) */
export const vendorPatchRow = (v: Vendor) => ({
  name: v.name.slice(0, 80) || "—",
  category: v.category,
  city: v.city,
  tagline: lt(v.tagline),
  description: lt(v.description),
  ai_assistant: v.aiAssistant !== false,
  cover: v.cover ?? "",
  portfolio: v.portfolio,
  phone: (v.phone ?? "").slice(0, 30),
  instagram: v.instagram ?? null,
  banner: v.banner ?? "",
  socials: (v.socials ?? {}) as Json,
  extra_categories: (v.extraCategories ?? []).filter((c) => c !== v.category).slice(0, 10),
  custom_directions: (v.customDirections ?? []).map((d) => d.trim().slice(0, 40)).filter(Boolean).slice(0, 20),
  years_on_market: Math.max(0, Math.round(v.yearsOnMarket || 0)),
  response_minutes: Math.max(0, Math.round(v.responseMinutes || 0)),
  specs: (v.specs ?? {}) as Json,
});

function setRemoteKnowledge(vendorId: string, data: Json) {
  if (!Array.isArray(data)) throw new Error("vendor knowledge sync failed");
  useDataStore.getState().update((db) => ({
    ...db,
    vendors: db.vendors.map((vendor) => vendor.id === vendorId ? { ...vendor, aiKnowledge: data as unknown as Vendor["aiKnowledge"] } : vendor),
  }));
}

export async function pullOwnVendorKnowledge(vendorId: string) {
  if (!catalogOnServer() || !isServerId(vendorId)) return;
  const { data, error } = await supabase().from("vendors").select("ai_knowledge").eq("id", vendorId).maybeSingle();
  if (!error && data) setRemoteKnowledge(vendorId, data.ai_knowledge);
}

export async function editVendorKnowledgeOnServer(vendorId: string, question: string | null, answer: string | null, remove: string | null) {
  const { data, error } = await supabase().rpc("vendor_edit_assistant_knowledge", {
    p_vendor: vendorId, p_question: question, p_answer: answer, p_remove: remove,
  });
  if (error) throw new Error(error.code === "22023" ? "invalid assistant answer" : "vendor knowledge save failed");
  setRemoteKnowledge(vendorId, data);
}

export const offerRow = (o: Offer) => ({
  id: o.id,
  vendor_id: o.vendorId,
  title: lt(o.title),
  description: lt(o.description),
  price: Math.max(0, Math.round(o.price)),
  unit: lt(o.unit),
  total_units: Math.max(1, Math.round(o.totalUnits || 1)),
  max_per_booking: o.maxPerBooking ?? null,
  capacity: o.capacity ?? null,
  photos: o.photos,
  premium: !!o.premium,
  active: o.active,
});

export const postRow = (p: Post) => ({
  id: p.id,
  vendor_id: p.vendorId,
  photos: p.photos.slice(0, 10),
  caption: lt(p.caption),
  category: p.category,
  offer_id: p.offerId && isServerId(p.offerId) ? p.offerId : null,
  ratio: Math.min(2.5, Math.max(0.5, p.ratio || 1.25)),
  created_at: p.createdAt,
});

// ── Pull ──────────────────────────────────────────────────────

const pendingVendors = new Set<string>();
let pulling: Promise<void> | null = null;

/** Loads the public catalog (and the signed-in vendor's own hidden things) into the local store */
export function pullCatalog(): Promise<void> {
  if (!catalogOnServer()) return Promise.resolve();
  pulling ??= doPull().finally(() => (pulling = null));
  return pulling;
}

let lastActivePing = 0;

async function doPull() {
  const db = supabase();
  const [vendors, offers, posts, categories] = await Promise.all([
    db.from("vendors").select("*").limit(2000),
    db.from("offers").select("*").limit(5000),
    db.from("posts").select("*").order("created_at", { ascending: false }).limit(5000),
    db.from("categories").select("*").order("sort_order"),
  ]);
  if (vendors.error || offers.error || posts.error) throw new Error(`catalog pull: ${(vendors.error ?? offers.error ?? posts.error)!.message}`);
  const sv = (vendors.data ?? []).map(vendorFromRow);
  const owners = new Set(sv.map((v) => v.ownerId));
  // the signed-in vendor's own blocked dates (owners only; others see free counts at booking)
  const me = useSession.getState().id;
  if (me && isServerId(me) && Date.now() - lastActivePing > 120_000) {
    lastActivePing = Date.now();
    void Promise.resolve(db.rpc("touch_last_active" as never)).catch(() => {});
  }
  const mine = new Set(sv.filter((v) => v.ownerId === me).map((v) => v.id));
  const myOffers = new Set((offers.data ?? []).filter((o) => mine.has(o.vendor_id)).map((o) => o.id));
  const blocks: AvailabilityBlock[] = [];
  if (myOffers.size) {
    const ids = [...myOffers];
    {
      const { data } = await db.from("availability_blocks").select("*").in("offer_id", ids);
      for (const b of data ?? []) blocks.push({ id: `${b.offer_id}:${b.date}`, offerId: b.offer_id, date: b.date, units: b.units });
    }
  }

  // platform settings (hidden prices, required documents…) and the signed-in vendor's documents
  await pullSettings().catch(() => {});
  for (const id of mine) await pullMyDocuments(id).catch(() => {});

  useDataStore.getState().update((d) => {
    // the vendor's own copy still being saved wins over the server's
    const keep = (id: string) => pendingVendors.has(id);
    const serverVendors = sv.map((v) => {
      const local = keep(v.id) && d.vendors.find((x) => x.id === v.id);
      return local ? { ...local, aiKnowledge: v.aiKnowledge } : v;
    });
    // local leftovers of a vendor the server knows (made before the catalog moved): dropped
    const localOnly = d.vendors.filter((v) => !isServerId(v.id) && !owners.has(v.ownerId));
    const vendorIds = new Set([...serverVendors, ...localOnly].map((v) => v.id));
    const so = (offers.data ?? []).map(offerFromRow);
    const sp = (posts.data ?? []).map(postFromRow);
    const sc = !categories.error && categories.data?.length ? categories.data.map(categoryFromRow) : null;
    return {
      ...d,
      ...(sc ? { categories: sc } : {}),
      vendors: [...serverVendors, ...localOnly],
      offers: [...so, ...d.offers.filter((o) => !isServerId(o.id) && vendorIds.has(o.vendorId))],
      posts: [...sp, ...d.posts.filter((p) => !isServerId(p.id) && vendorIds.has(p.vendorId))],
      // the owner's blocked dates come from the server; nobody else's are kept locally
      blocks: [...blocks, ...d.blocks.filter((b) => !isServerId(b.offerId))],
      stats: [...d.stats, ...serverVendors.filter((v) => !d.stats.some((s) => s.vendorId === v.id)).map((v) => ({ vendorId: v.id, views: 0 }))],
    };
  });  // reviews, comments, likes; the signed-in user's saves and liked vendors
  await pullSocial().catch((e) => console.warn("[social] pull", e));
}

// ── Push (the vendor's own edits) ─────────────────────────────

/** Uploads the vendor's local photos and saves the editable fields */
export async function pushVendor(id: string): Promise<void> {
  const v = getDB().vendors.find((x) => x.id === id);
  if (!v || !isServerId(id)) return;
  const portfolio = await uploadPhotos(v.portfolio, v.ownerId);
  const cover = v.cover ? await uploadPhoto(v.cover, v.ownerId) : "";
  const banner = v.banner ? await uploadPhoto(v.banner, v.ownerId) : "";
  if (portfolio.some((p, i) => p !== v.portfolio[i]) || cover !== v.cover || banner !== (v.banner ?? "")) {
    useDataStore.getState().update((d) => ({
      ...d,
      vendors: d.vendors.map((x) => (x.id === id ? { ...x, portfolio, cover, banner: banner || undefined } : x)),
    }));
  }
  const { error } = await supabase()
    .from("vendors")
    .update(vendorPatchRow({ ...v, portfolio, cover, banner }))
    .eq("id", id);
  if (error) throw new Error(`vendor save: ${error.message}`);
  pendingVendors.delete(id);
}

const timers = new Map<string, ReturnType<typeof setTimeout>>();
/** Profile edits are saved a moment after typing stops */
export function scheduleVendorPush(id: string) {
  if (!isServerId(id)) return;
  pendingVendors.add(id);
  const t = timers.get(id);
  if (t) clearTimeout(t);
  timers.set(
    id,
    setTimeout(() => {
      timers.delete(id);
      pushVendor(id).catch((e) => console.warn("[catalog] vendor save", e));
    }, 800),
  );
}
if (typeof window !== "undefined") {
  window.addEventListener("pagehide", () => {
    for (const [id, t] of timers) {
      clearTimeout(t);
      void pushVendor(id).catch(() => {});
    }
  });
}

/** Saves an offer (photos uploaded first); the local copy gets the uploaded links */
export async function pushOffer(id: string): Promise<void> {
  const o = getDB().offers.find((x) => x.id === id);
  const v = o && getDB().vendors.find((x) => x.id === o.vendorId);
  if (!o || !v || !isServerId(o.id) || !isServerId(v.id)) return;
  const photos = await uploadPhotos(o.photos, v.ownerId);
  if (photos.some((p, i) => p !== o.photos[i])) {
    useDataStore.getState().update((d) => ({ ...d, offers: d.offers.map((x) => (x.id === id ? { ...x, photos } : x)) }));
  }
  const { error } = await supabase().from("offers").upsert(offerRow({ ...o, photos }));
  if (error) throw new Error(`offer save: ${error.message}`);
}

export async function deleteOfferOnServer(id: string) {
  if (!isServerId(id)) return;
  const { error } = await supabase().from("offers").delete().eq("id", id);
  if (error) throw new Error(`offer delete: ${error.message}`);
}

export async function pushPost(id: string): Promise<void> {
  const p = getDB().posts.find((x) => x.id === id);
  const v = p && getDB().vendors.find((x) => x.id === p.vendorId);
  if (!p || !v || !isServerId(p.id) || !isServerId(v.id)) return;
  const photos = await uploadPhotos(p.photos, v.ownerId);
  if (photos.some((x, i) => x !== p.photos[i])) {
    useDataStore.getState().update((d) => ({ ...d, posts: d.posts.map((x) => (x.id === id ? { ...x, photos } : x)) }));
  }
  const { error } = await supabase().from("posts").upsert(postRow({ ...p, photos }));
  if (error) throw new Error(`post save: ${error.message}`);
}

export async function deletePostOnServer(id: string) {
  if (!isServerId(id)) return;
  const { error } = await supabase().from("posts").delete().eq("id", id);
  if (error) throw new Error(`post delete: ${error.message}`);
}

/** A blocked count for a date: 0 removes the block */
export async function pushBlock(offerId: string, date: string, units: number) {
  if (!isServerId(offerId)) return;
  const q = supabase().from("availability_blocks");
  const { error } = units > 0 ? await q.upsert({ offer_id: offerId, date, units }) : await q.delete().eq("offer_id", offerId).eq("date", date);
  if (error) throw new Error(`availability save: ${error.message}`);
}

export async function trackViewOnServer(vendorId: string) {
  if (!isServerId(vendorId)) return;
  const { error } = await supabase().rpc("track_view", { p_vendor: vendorId });
  if (error) console.warn("[catalog] view", error.message);
}
