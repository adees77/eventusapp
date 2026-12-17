"use client";

/** Invitation designs, guests, RSVPs and views. */
import { assert, can, type Actor } from "../policies";
import { getDB } from "../store";
import type { Invitation, InvitationGuest, InvitationRsvp } from "../types";
import { currentActor, now, uid, update } from "./_core";
import { notify } from "./notifications";
import { routes } from "@/lib/routes";
import {
  deleteInvitationOnServer,
  invitationsOnServer,
  isServerId,
  pushInvitation,
  recordViewOnServer,
  resetGuestDevicesOnServer,
  schedulePush,
  submitRsvpOnServer,
} from "../remote/invitations";
import { isSupabaseConfigured } from "@/lib/supabase/client";

// ── Invitations ───────────────────────────────────────────────

type InvitationInput = Omit<Invitation, "id" | "ownerId" | "rsvps" | "guests" | "views" | "createdAt" | "updatedAt">;

export async function createInvitation(input: InvitationInput): Promise<Invitation> {
  const actor = currentActor();
  assert(can.manageInvitation(actor, actor.id), "manageInvitation");
  // new invitations open only through personal links: a forwarded link shows nothing (the common link can be turned on)
  const inv: Invitation = { openLink: false, ...input, id: uid("inv"), ownerId: actor.id, rsvps: [], guests: [], views: [], createdAt: now(), updatedAt: now() };
  update((d) => ({ ...d, invitations: [...d.invitations, inv] }));
  // saved on the server at once, so the link works for guests right away
  if (invitationsOnServer(actor.id)) await pushInvitation(inv.id);
  return inv;
}

export async function updateInvitation(id: string, patch: Partial<InvitationInput>) {
  const actor = currentActor();
  const inv = getDB().invitations.find((x) => x.id === id);
  if (!inv) return;
  assert(can.manageInvitation(actor, inv.ownerId), "manageInvitation");
  update((d) => ({
    ...d,
    invitations: d.invitations.map((x) => (x.id === id ? { ...x, ...patch, id: x.id, ownerId: x.ownerId, rsvps: x.rsvps, guests: x.guests, views: x.views, updatedAt: now() } : x)),
  }));
  if (invitationsOnServer(inv.ownerId)) schedulePush(id);
}

export async function duplicateInvitation(id: string): Promise<Invitation | undefined> {
  const actor = currentActor();
  const inv = getDB().invitations.find((x) => x.id === id);
  if (!inv) return;
  assert(can.manageInvitation(actor, inv.ownerId), "manageInvitation");
  return createInvitation({
    eventId: inv.eventId,
    templateId: inv.templateId,
    style: inv.style,
    occasion: inv.occasion,
    heading: inv.heading,
    names: inv.names,
    message: inv.message,
    date: inv.date,
    time: inv.time,
    venue: inv.venue,
    address: inv.address,
    dressCode: inv.dressCode,
    contact: inv.contact,
    photo: inv.photo,
    design: structuredClone(inv.design),
  });
}

export async function deleteInvitation(id: string) {
  const actor = currentActor();
  const inv = getDB().invitations.find((x) => x.id === id);
  if (!inv) return;
  assert(can.manageInvitation(actor, inv.ownerId), "manageInvitation");
  if (invitationsOnServer(inv.ownerId) && isServerId(id)) await deleteInvitationOnServer(id);
  update((d) => ({ ...d, invitations: d.invitations.filter((x) => x.id !== id) }));
}

/** Public: anyone with the link can answer. One answer per name (latest wins). */
export async function submitRsvp(invitationId: string, input: Omit<InvitationRsvp, "id" | "createdAt">) {
  const name = input.name.trim().slice(0, 80);
  if (!name) throw new Error("Name required");
  const inv = getDB().invitations.find((x) => x.id === invitationId);
  const guestId = inv?.guests.some((g) => g.id === input.guestId) ? input.guestId : undefined;
  const rsvp: InvitationRsvp = {
    id: uid("r"),
    guestId,
    name,
    attending: input.attending,
    guests: input.attending ? Math.min(10, Math.max(1, Math.floor(input.guests))) : 0,
    note: input.note?.trim().slice(0, 300) || undefined,
    createdAt: now(),
  };
  // a server invitation (any device): the answer goes to the owner through Supabase
  if (isServerId(invitationId) && isSupabaseConfigured()) {
    const sentGuest = isServerId(input.guestId) ? input.guestId : undefined;
    rsvp.id = await submitRsvpOnServer(invitationId, { ...rsvp, guestId: sentGuest });
    rsvp.guestId = sentGuest;
    if (!inv) return rsvp;
  }
  update((d) => ({
    ...d,
    invitations: d.invitations.map((x) =>
      x.id === invitationId
        ? {
            ...x,
            rsvps: [
              ...x.rsvps.filter((r) => (guestId ? r.guestId !== guestId : r.guestId || r.name.toLowerCase() !== name.toLowerCase())),
              rsvp,
            ],
          }
        : x,
    ),
  }));
  if (inv && !isServerId(invitationId)) {
    notify(
      inv.ownerId,
      "rsvp",
      rsvp.attending
        ? { ru: `${name} придёт${rsvp.guests > 1 ? ` (+${rsvp.guests - 1})` : ""}`, en: `${name} is coming${rsvp.guests > 1 ? ` (+${rsvp.guests - 1})` : ""}` }
        : { ru: `${name} не сможет прийти`, en: `${name} can't come` },
      routes.invitationStats(inv.id),
    );
  }
  return rsvp;
}

/** Public: a guest opened the page (personal link → marks the guest as opened) */
export async function recordInvitationView(invitationId: string, guestId?: string) {
  if (isServerId(invitationId) && isSupabaseConfigured()) return recordViewOnServer(invitationId, guestId);
  const ts = now();
  update((d) => ({
    ...d,
    invitations: d.invitations.map((x) =>
      x.id === invitationId
        ? {
            ...x,
            views: [...x.views, { at: ts, guestId: x.guests.some((g) => g.id === guestId) ? guestId : undefined }].slice(-2000),
            guests: x.guests.map((g) => (g.id === guestId && !g.openedAt ? { ...g, openedAt: ts } : g)),
          }
        : x,
    ),
  }));
}

function editGuests(actor: Actor, invitationId: string, fn: (g: InvitationGuest[]) => InvitationGuest[]) {
  const inv = getDB().invitations.find((x) => x.id === invitationId);
  if (!inv) return;
  assert(can.manageInvitation(actor, inv.ownerId), "manageInvitation");
  update((d) => ({ ...d, invitations: d.invitations.map((x) => (x.id === invitationId ? { ...x, guests: fn(x.guests) } : x)) }));
  if (invitationsOnServer(inv.ownerId)) schedulePush(invitationId, 300);
}

export async function addGuests(invitationId: string, list: Omit<InvitationGuest, "id">[]) {
  const actor = currentActor();
  const clean = list
    .map((g) => ({ ...g, name: g.name.trim().slice(0, 80), phone: g.phone?.trim().slice(0, 32) || undefined, group: g.group?.trim().slice(0, 40) || undefined, seats: Math.min(10, Math.max(1, Math.floor(g.seats || 1))) }))
    .filter((g) => g.name);
  editGuests(actor, invitationId, (gs) => [...gs, ...clean.map((g) => ({ ...g, id: uid("g") }))]);
  return clean.length;
}

export async function updateGuest(invitationId: string, guestId: string, patch: Partial<Omit<InvitationGuest, "id">>) {
  const actor = currentActor();
  editGuests(actor, invitationId, (gs) => gs.map((g) => (g.id === guestId ? { ...g, ...patch } : g)));
}

export async function removeGuest(invitationId: string, guestId: string) {
  const actor = currentActor();
  editGuests(actor, invitationId, (gs) => gs.filter((g) => g.id !== guestId));
}

export async function markGuestsSent(invitationId: string, guestIds: string[]) {
  const actor = currentActor();
  const ts = now();
  editGuests(actor, invitationId, (gs) => gs.map((g) => (guestIds.includes(g.id) ? { ...g, sentAt: g.sentAt ?? ts } : g)));
}

/** The host lets a guest open their personal link on another phone (the link remembers two devices) */
export async function resetGuestDevices(invitationId: string, guestId: string) {
  const actor = currentActor();
  const inv = getDB().invitations.find((x) => x.id === invitationId);
  if (!inv) return;
  assert(can.manageInvitation(actor, inv.ownerId), "manageInvitation");
  if (invitationsOnServer(inv.ownerId)) await resetGuestDevicesOnServer(guestId);
}
