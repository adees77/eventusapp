"use client";

/** Sign-up, profile and onboarding. */
import { assert, can, type Actor } from "../policies";
import { getDB } from "../store";
import { useSession } from "@/lib/session";
import { latinSlug } from "@/lib/text/slug";
import type { CategoryId, ChecklistItem, EventItem, LText, Offer, Post, Role, User, Vendor, VendorSpecs } from "../types";
import { sanitizeSpecs } from "../specs";
import { asActor, currentActor, now, uid, update } from "./_core";
import { createEvent, setChecklist } from "./events";
import { DEFAULT_PREPAY_PERCENT } from "../seed/moderation";
import { pullAccount, pushCabinetRole, pushClientOnboarding, pushClientSignup, pushVendorSignUp, remoteAccounts, type RemoteAccount, type VendorSignUpResult } from "../remote-account";
import { isServerId } from "../remote/invitations";
import { updateProfileOnServer } from "../remote/social";

// ── Sign-up & onboarding ──────────────────────────────────────

const CHECKLIST_TITLES: Partial<Record<CategoryId, string>> = {
  halls: "Банкетный зал",
  cars: "Кортеж",
  hosts: "Ведущий",
  photo: "Фото и видео",
  decor: "Декор",
  music: "Музыка",
  furniture: "Мебель",
  cakes: "Торт",
  beauty: "Образ и визаж",
  attire: "Платье и костюм",
  traditional: "Той-атрибутика",
  shows: "Шоу-программа",
};

/** Finds a user by email or creates a fresh one that still has to go through onboarding */
export async function upsertAuthUser(input: {
  email: string;
  name?: string;
  provider: "google" | "email";
  /** Supabase Auth user id: the account keeps it, so stage 4 can move its data to the server as is */
  id?: string;
  /** profiles.role from Supabase (lib/auth/supabase.ts) — the only source of the admin role in live mode */
  serverAdmin?: boolean;
}): Promise<User> {
  const email = input.email.trim().toLowerCase();
  const db = getDB();
  const existing = input.id ? db.users.find((u) => u.id === input.id) : db.users.find((u) => u.email?.toLowerCase() === email);
  if (existing) {
    if (input.serverAdmin === undefined) return existing;
    const role: Role = input.serverAdmin ? "admin" : existing.role === "admin" ? "client" : existing.role;
    const next: User = { ...existing, role, name: existing.name || (input.name ?? "").trim().slice(0, 80), email, needsOnboarding: role === "admin" ? false : existing.needsOnboarding };
    update((d) => ({ ...d, users: d.users.map((u) => (u.id === existing.id ? next : u)) }));
    return next;
  }
  const user: User = {
    id: input.id ?? uid("u"),
    role: input.serverAdmin ? "admin" : "client",
    name: (input.name ?? "").trim().slice(0, 80),
    email,
    authProvider: input.provider,
    needsOnboarding: !input.serverAdmin,
    createdAt: now(),
  };
  update((d) => ({ ...d, users: [...d.users, user] }));
  return user;
}

export async function updateProfile(patch: { name?: string; city?: string; phone?: string }) {
  const actor = currentActor();
  assert(can.editProfile(actor, actor.id), "editProfile");
  if (remoteAccounts() && isServerId(actor.id)) {
    await updateProfileOnServer(actor.id, {
      ...(patch.name !== undefined && { name: patch.name.trim().slice(0, 80) }),
      ...(patch.city !== undefined && { city: patch.city }),
      ...(patch.phone !== undefined && { phone: patch.phone.trim().slice(0, 32) }),
    });
  }
  update((d) => ({
    ...d,
    users: d.users.map((u) =>
      u.id === actor.id
        ? {
            ...u,
            ...(patch.name !== undefined && { name: patch.name.trim().slice(0, 80) }),
            ...(patch.city !== undefined && { city: patch.city }),
            ...(patch.phone !== undefined && { phone: patch.phone.trim().slice(0, 32) }),
          }
        : u,
    ),
  }));
}

/** The imitation's email change (real accounts confirm a link, then sign-in brings the new address) */
export async function updateEmail(raw: string) {
  const actor = currentActor();
  assert(can.editProfile(actor, actor.id), "editProfile");
  const email = raw.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("Invalid email");
  if (getDB().users.some((u) => u.id !== actor.id && u.email?.toLowerCase() === email)) throw new Error("Email is taken");
  update((d) => ({ ...d, users: d.users.map((u) => (u.id === actor.id ? { ...u, email } : u)) }));
}

function finishOnboarding(userId: string, role: "client" | "vendor") {
  update((d) => ({
    ...d,
    users: d.users.map((u) => (u.id === userId ? { ...u, role, needsOnboarding: false, onboardedAt: now() } : u)),
  }));
}

/** Switch between the two cabinets of an account that already has a vendor profile. */
export async function switchCabinetRole(role: "client" | "vendor") {
  const actor = currentActor();
  const db = getDB();
  const user = db.users.find((u) => u.id === actor.id);
  assert(!!user && !user.needsOnboarding && user.role !== "admin" && db.vendors.some((v) => v.ownerId === actor.id), "setCabinetRole");
  if (user.role === role) return;
  if (isServerId(actor.id)) await pushCabinetRole(role);
  update((d) => ({ ...d, users: d.users.map((u) => u.id === actor.id ? { ...u, role } : u) }));
  useSession.getState().setRole(role, actor.id);
}

/** A client can explore without creating an event or starting a conversation. */
export async function completeClientSignup() {
  const actor = currentActor();
  assert(actor.role === "client", "completeClientSignup");
  await pushClientSignup();
  finishOnboarding(actor.id, "client");
}

/** Client branch: creates the first event with a checklist ordered by what matters most */
export async function completeClientOnboarding(
  input: {
    name: string;
    city: string;
    event: { title: string; date: string; guests: number; budget: number };
    priorities: CategoryId[];
  },
): Promise<EventItem> {
  const actor = currentActor();
  const client: Actor = { id: actor.id, role: "client" };
  await updateProfile({ name: input.name, city: input.city });
  const e = await asActor(client, () => createEvent({ ...input.event, city: input.city }));
  const order: CategoryId[] = [...input.priorities, ...e.checklist.flatMap((c) => (c.category ? [c.category] : []))];
  const seen = new Set<CategoryId>();
  const categories = getDB().categories;
  const checklist: ChecklistItem[] = order
    .filter((c) => !seen.has(c) && seen.add(c))
    .map((c, i) => ({ id: `c${i}`, title: CHECKLIST_TITLES[c] ?? categories.find((x) => x.id === c)?.name.ru ?? c, done: false, category: c }));
  await asActor(client, () => setChecklist(e.id, checklist));
  finishOnboarding(actor.id, "client");
  // the server remembers the account is set up: the next sign-in on any device skips onboarding
  await pushClientOnboarding({ name: input.name, city: input.city, event: input.event, checklist });
  return { ...e, checklist };
}

/**
 * The whole vendor sign-up in ONE store update: profile, vendor with details and
 * optional photos, service and post, onboarding done. A single write leaves
 * nothing half-saved (another tab, a failed storage write, a closed tab) and also
 * finishes an earlier interrupted attempt by reusing the vendor it created.
 */
export async function signUpVendor(
  input: {
    ownerName: string;
    name: string;
    category: CategoryId;
    city: string;
    phone?: string;
    tagline: string;
    specs: VendorSpecs;
    photos: string[];
    offer?: { title: string; price: number; unit: LText };
  },
): Promise<{ vendor: Vendor; offerId?: string; postId?: string }> {
  const actor = currentActor();
  assert(actor.role !== "admin", "signUpVendor");
  const db = getDB();
  const existing = db.vendors.find((v) => v.ownerId === actor.id);
  const existingOffer = db.offers.find((o) => o.vendorId === existing?.id);
  const existingPost = db.posts.find((p) => p.vendorId === existing?.id);
  const name = input.name.trim().slice(0, 80);
  const tagline = input.tagline.trim().slice(0, 160);
  const photos = input.photos.slice(0, 10);
  // latin letters only: links stay short and readable (eventusai.app/v/zushty-1a2b)
  const slugBase = latinSlug(name);
  const base: Vendor = existing ?? {
    id: uid("v"),
    ownerId: actor.id,
    slug: `${slugBase}-${Math.random().toString(36).slice(2, 6)}`,
    name,
    category: input.category,
    city: input.city,
    tagline: { ru: tagline, en: tagline },
    description: { ru: "", en: "" },
    rating: 0,
    reviewsCount: 0,
    verified: false,
    // the platform may keep new vendors out of the catalog until their papers are checked
    hidden: !!db.settings?.hideUnverified,
    prepayPercent: db.settings?.defaultPrepayPercent ?? DEFAULT_PREPAY_PERCENT,
    cover: "",
    portfolio: [],
    phone: "",
    yearsOnMarket: 0,
    responseMinutes: 30,
    createdAt: now(),
    ordersBase: 0,
  };
  const portfolio = photos.filter((p, i, a) => a.indexOf(p) === i);
  const vendor: Vendor = {
    ...base,
    name,
    category: input.category,
    city: input.city,
    tagline: { ru: tagline, en: tagline },
    phone: input.phone?.trim().slice(0, 30) ?? base.phone,
    specs: sanitizeSpecs(input.category, input.specs),
    portfolio: portfolio.length ? portfolio : base.portfolio,
    cover: photos[0] ?? base.cover,
  };
  const offer: Offer | undefined = input.offer && !existingOffer ? {
    id: uid("o"),
    vendorId: vendor.id,
    title: { ru: input.offer.title.trim().slice(0, 100), en: input.offer.title.trim().slice(0, 100) },
    description: { ru: tagline, en: tagline },
    price: Math.max(0, Math.round(input.offer.price)),
    unit: input.offer.unit,
    totalUnits: 1,
    photos: photos.slice(0, 2),
    active: true,
  } : undefined;
  const post: Post | undefined = photos.length && !existingPost ? {
    id: uid("p"),
    vendorId: vendor.id,
    photos,
    caption: { ru: tagline, en: tagline },
    category: input.category,
    offerId: existingOffer?.id ?? offer?.id,
    baseLikes: 0,
    ratio: 1.25,
    createdAt: now(),
  } : undefined;
  const server = isServerId(actor.id) ? await pushVendorSignUp({ ownerName: input.ownerName.trim() || vendor.name, vendor, offer: input.offer }) : null;
  update((d) => ({
    ...d,
    users: d.users.map((u) =>
      u.id === actor.id
        ? {
            ...u,
            name: input.ownerName.trim().slice(0, 80) || u.name,
            city: input.city,
            ...(input.phone?.trim() && { phone: input.phone.trim().slice(0, 32) }),
            role: "vendor" as const,
            needsOnboarding: false,
            onboardedAt: now(),
          }
        : u,
    ),
    vendors: existing ? d.vendors.map((v) => (v.id === vendor.id ? vendor : v)) : [...d.vendors, vendor],
    stats: existing ? d.stats : [...d.stats, { vendorId: vendor.id, views: 0 }],
    offers: offer ? [...d.offers, offer] : d.offers,
    posts: post ? [post, ...d.posts] : d.posts,
  }));
  const offerId = existingOffer?.id ?? offer?.id;
  const postId = existingPost?.id ?? post?.id;
  if (!server) return { vendor, offerId, postId };
  adoptServerVendor(vendor.id, server, offerId, postId);
  const saved = getDB().vendors.find((x) => x.id === server.vendorId)!;
  return { vendor: saved, offerId: server.offerId, postId: server.postId };
}

function adoptServerVendor(localId: string, server: VendorSignUpResult, offerId?: string, postId?: string) {
  const photo = (p: string) => server.photos[p] ?? p;
  const ids = (id: string | undefined, from: string | undefined, to: string | undefined) => (id && id === from && to ? to : id);
  update((d) => ({
    ...d,
    vendors: d.vendors.map((v) =>
      v.id === localId ? { ...v, id: server.vendorId, slug: server.slug, cover: photo(v.cover), portfolio: v.portfolio.map(photo) } : v,
    ),
    stats: d.stats.map((s) => (s.vendorId === localId ? { ...s, vendorId: server.vendorId } : s)),
    offers: d.offers.map((o) =>
      o.vendorId === localId ? { ...o, id: ids(o.id, offerId, server.offerId)!, vendorId: server.vendorId, photos: o.photos.map(photo) } : o,
    ),
    posts: d.posts.map((p) =>
      p.vendorId === localId
        ? { ...p, id: ids(p.id, postId, server.postId)!, vendorId: server.vendorId, offerId: ids(p.offerId, offerId, server.offerId), photos: p.photos.map(photo) }
        : p,
    ),
    documents: d.documents.map((x) => (x.vendorId === localId ? { ...x, vendorId: server.vendorId } : x)),
  }));
}

// ── Returning accounts (real sign-in) ─────────────────────────

/**
 * Called right after a real sign-in. The server is asked what it knows:
 * - it saw the account finish onboarding but this browser did not (new device,
 *   cleared site data) → the account is restored here, no onboarding again;
 * - this browser finished onboarding but the server never heard of it (accounts
 *   set up before the server kept track) → it is told now.
 * Network trouble leaves everything as it was.
 */
export async function syncAccountWithServer(userId: string): Promise<boolean> {
  const remote = await pullAccount(userId).catch(() => null);
  if (!remote) return false;
  const user = getDB().users.find((u) => u.id === userId);
  if (!user) return false;
  if (remote === "onboarding") {
    if (!user.needsOnboarding) await mirrorLocalAccount(userId).catch((e) => console.warn("[account] retry onboarding", e));
  } else {
    restoreAccount(userId, remote);
  }
  return true;
}

function restoreAccount(userId: string, r: RemoteAccount) {
  update((d) => {
    const has = <T extends { id: string }>(list: T[], id: string) => list.some((x) => x.id === id);
    const keepVendor = d.vendors.find((v) => v.ownerId === userId);
    const vendor = !keepVendor && r.vendor ? r.vendor : undefined;
    // a vendor without a vendor row on the server goes through the vendor form again (the server finishes the half-made sign-up)
    if (r.role === "vendor" && !keepVendor && !vendor) return d;
    return {
      ...d,
      users: d.users.map((u) =>
        u.id === userId
          ? {
              ...u,
              role: r.role === "admin" ? "client" : r.role,
              name: u.name || r.name,
              ...(r.phone && !u.phone && { phone: r.phone }),
              ...(r.city && !u.city && { city: r.city }),
              needsOnboarding: false,
              onboardedAt: u.onboardedAt ?? r.onboardedAt ?? now(),
            }
          : u,
      ),
      events: [...d.events, ...r.events.filter((e) => !has(d.events, e.id))],
      ...(vendor && {
        vendors: [...d.vendors, vendor],
        stats: [...d.stats, { vendorId: vendor.id, views: 0 }],
        offers: [...d.offers, ...r.offers.filter((o) => !has(d.offers, o.id))],
        posts: [...r.posts.filter((p) => !has(d.posts, p.id)), ...d.posts],
      }),
    };
  });
}

async function mirrorLocalAccount(userId: string) {
  const db = getDB();
  const user = db.users.find((u) => u.id === userId);
  if (!user) return;
  if (user.role === "vendor") {
    const vendor = db.vendors.find((v) => v.ownerId === userId);
    const offer = vendor && db.offers.find((o) => o.vendorId === vendor.id);
    if (vendor) {
      const server = await pushVendorSignUp({
        ownerName: user.name || vendor.name,
        vendor,
        offer: offer ? { title: offer.title.ru, price: offer.price, unit: offer.unit } : undefined,
      });
      const post = db.posts.find((p) => p.vendorId === vendor.id);
      if (server) adoptServerVendor(vendor.id, server, offer?.id, post?.id);
    }
    return;
  }
  if (user.role !== "client") return;
  const event = db.events.filter((e) => e.clientId === userId).sort((a, b) => a.createdAt.localeCompare(b.createdAt))[0];
  if (event)
    await pushClientOnboarding({
      name: user.name,
      city: user.city ?? event.city,
      event: { title: event.title, date: event.date, guests: event.guests, budget: event.budget },
      checklist: event.checklist,
    });
  else await pushClientSignup();
}
