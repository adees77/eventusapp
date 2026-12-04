"use client";

/** Platform settings and user blocking (admin). */
import { assert, DOC_KINDS } from "../policies";
import type { PlatformSettings, User } from "../types";
import { currentActor, update } from "./_core";
import { adminAct, adminOnServer, pullAdminData as pullServer } from "../remote/admin";

// ── Platform settings & users (admin) ─────────────────────────

export async function updateSettings(patch: Partial<PlatformSettings>) {
  const actor = currentActor();
  assert(actor.role === "admin", "settings");
  if (adminOnServer()) return adminAct("settings", patch as Record<string, unknown>);
  const clamp = (n: number | undefined, max: number) => (n === undefined ? undefined : Math.min(max, Math.max(0, Math.round(n))));
  update((d) => ({
    ...d,
    settings: {
      ...d.settings,
      ...(patch.feePercent !== undefined && { feePercent: clamp(patch.feePercent, 30)! }),
      ...(patch.defaultPrepayPercent !== undefined && { defaultPrepayPercent: clamp(patch.defaultPrepayPercent, 100)! }),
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
