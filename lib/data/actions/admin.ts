"use client";

/** Platform settings and user blocking (admin). */
import { assert, DOC_KINDS } from "../policies";
import { getDB } from "../store";
import type { CategoryId, LText, PlatformSettings, User } from "../types";
import { currentActor, update } from "./_core";
import { adminAct, adminOnServer, pullAdminData as pullServer } from "../remote/admin";

// ── Platform settings & users (admin) ─────────────────────────

export async function updateSettings(patch: Partial<PlatformSettings>) {
  const actor = currentActor();
  assert(actor.role === "admin", "settings");
  if (adminOnServer()) return adminAct("settings", patch as Record<string, unknown>);
  const clamp = (n: number | undefined, max: number) => (n === undefined ? undefined : Math.min(max, Math.max(0, Math.round(n))));
  const prepayPercent = clamp(patch.defaultPrepayPercent, 100);
  update((d) => ({
    ...d,
    ...(prepayPercent !== undefined && { vendors: d.vendors.map((vendor) => ({ ...vendor, prepayPercent })) }),
    settings: {
      ...d.settings,
      ...(patch.feePercent !== undefined && { feePercent: clamp(patch.feePercent, 30)! }),
      ...(patch.feeMode && { feeMode: patch.feeMode }),
      ...(patch.categoryFees && {
        categoryFees: Object.fromEntries(
          Object.entries(patch.categoryFees)
            .filter(([, v]) => Number.isFinite(v) && v >= 0)
            .map(([k, v]) => [k.slice(0, 40), Math.min(100_000_000, Math.round(v))]),
        ),
      }),
      ...(prepayPercent !== undefined && { defaultPrepayPercent: prepayPercent }),
      ...(patch.autoReleaseDays !== undefined && { autoReleaseDays: clamp(patch.autoReleaseDays, 60)! }),
      ...(patch.autoHideComplaints !== undefined && { autoHideComplaints: clamp(patch.autoHideComplaints, 20)! }),
      ...(patch.lowRatingThreshold !== undefined && { lowRatingThreshold: Math.min(4, Math.max(1, Math.round(patch.lowRatingThreshold))) }),
      ...(patch.requiredDocs && { requiredDocs: patch.requiredDocs.filter((k, i, a) => DOC_KINDS.includes(k) && a.indexOf(k) === i) }),
      ...(patch.notifyOnComplaint !== undefined && { notifyOnComplaint: !!patch.notifyOnComplaint }),
      ...(patch.hideUnverified !== undefined && { hideUnverified: !!patch.hideUnverified }),
      ...(patch.hidePrices !== undefined && { hidePrices: !!patch.hidePrices }),
      ...(patch.supportPhone !== undefined && { supportPhone: patch.supportPhone.trim().slice(0, 40) }),
      ...(patch.supportEmail !== undefined && { supportEmail: patch.supportEmail.trim().slice(0, 80) }),
    },
  }));
}

const SERVER_ACCOUNT = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function setUserBlocked(userId: string, blocked: boolean) {
  const actor = currentActor();
  assert(actor.role === "admin" && userId !== actor.id, "blockUser");
  // a real account (Supabase, uuid id): the server bans it and ends its sessions first; demo users stay local
  if (SERVER_ACCOUNT.test(userId)) {
    const res = await fetch("/api/admin/users/block", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ id: userId, blocked }),
    });
    if (!res.ok) throw new Error(`block on server failed: ${res.status}`);
  }
  update((d) => ({ ...d, users: d.users.map((u) => (u.id === userId ? { ...u, blocked } : u)) }));
}

/**
 * Real sign-ups from Supabase (GET /api/admin/users) into the panel's own data: new accounts are added,
 * known ones get the server's fields. Until stage 4 the panel otherwise sees only this browser's data.
 */
export async function importServerUsers(users: User[]) {
  const actor = currentActor();
  assert(actor.role === "admin", "importUsers");
  update((d) => {
    const byId = new Map(users.map((u) => [u.id, u]));
    const known = d.users.map((u) => (byId.has(u.id) ? { ...u, ...byId.get(u.id)! } : u));
    const added = users.filter((u) => !d.users.some((x) => x.id === u.id));
    return { ...d, users: [...known, ...added] };
  });
}

/** The panel's real data (live mode): vendors, posts, reviews, bookings, money, documents, complaints, settings */
export async function pullAdminData() {
  assert(currentActor().role === "admin", "adminData");
  await pullServer();
}

const CYR_LAT: Record<string, string> = {
  а: "a", б: "b", в: "v", г: "g", д: "d", е: "e", ё: "yo", ж: "zh", з: "z", и: "i", й: "j",
  к: "k", л: "l", м: "m", н: "n", о: "o", п: "p", р: "r", с: "s", т: "t", у: "u", ф: "f",
  х: "h", ц: "ts", ч: "ch", ш: "sh", щ: "sch", ъ: "", ы: "y", ь: "", э: "e", ю: "yu", я: "ya",
  ң: "n", ү: "u", ө: "o",
};

function slugifyCategory(raw: string): string {
  const lat = raw
    .toLowerCase()
    .split("")
    .map((ch) => CYR_LAT[ch] ?? ch)
    .join("");
  const clean = lat.replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 32);
  return clean.length >= 2 ? clean : `cat-${Date.now().toString(36)}`;
}

export async function addCategory(input: { id?: string; name: LText; icon?: string }) {
  const actor = currentActor();
  assert(actor.role === "admin", "settings");
  const ru = input.name.ru.trim().slice(0, 60);
  const en = (input.name.en.trim() || ru).slice(0, 60);
  if (!ru) throw new Error("Category name is required");
  const existing = new Set(getDB().categories.map((c) => c.id));
  const base = (input.id?.trim() || slugifyCategory(en || ru)).toLowerCase().replace(/[^a-z0-9-]/g, "");
  let id = base.length >= 2 ? base.slice(0, 40) : `cat-${Date.now().toString(36)}`;
  let suffix = 2;
  while (existing.has(id)) {
    id = `${base.slice(0, 34)}-${suffix++}`;
  }
  const icon = (input.icon ?? "tag").trim().slice(0, 30) || "tag";
  if (adminOnServer()) {
    await adminAct("category_add", { id, name: { ru, en }, icon });
    return;
  }
  update((d) => ({
    ...d,
    categories: [
      ...d.categories,
      { id, name: { ru, en }, icon, order: d.categories.reduce((m, c) => Math.max(m, c.order), 0) + 1 },
    ],
  }));
}

/** Rename a category in each UI language (empty en → ru, empty ky/uz → fall back to ru on screen) and change its icon */
export async function updateCategory(id: CategoryId, input: { name: LText; icon?: string }) {
  const actor = currentActor();
  assert(actor.role === "admin", "settings");
  const clean = (x?: string) => (x ?? "").trim().slice(0, 60);
  const ru = clean(input.name.ru);
  if (!ru) throw new Error("Category name is required");
  const name: LText = { ru, en: clean(input.name.en) || ru };
  if (clean(input.name.ky)) name.ky = clean(input.name.ky);
  if (clean(input.name.uz)) name.uz = clean(input.name.uz);
  const current = getDB().categories.find((c) => c.id === id);
  if (!current) throw new Error("Category not found");
  const icon = (input.icon ?? current.icon).trim().slice(0, 30) || current.icon;
  if (adminOnServer()) {
    await adminAct("category_update", { id, name, icon });
    return;
  }
  update((d) => ({ ...d, categories: d.categories.map((c) => (c.id === id ? { ...c, name, icon } : c)) }));
}

export async function removeCategory(id: CategoryId) {
  const actor = currentActor();
  assert(actor.role === "admin", "settings");
  const db = getDB();
  if (db.vendors.some((v) => v.category === id)) {
    throw new Error("Category has vendors");
  }
  if (adminOnServer()) {
    await adminAct("category_remove", { id });
    return;
  }
  update((d) => ({ ...d, categories: d.categories.filter((c) => c.id !== id) }));
}
