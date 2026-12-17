"use client";

/**
 * Invitations on the server (Supabase), for live accounts. The local store stays the editor's
 * working copy; this module mirrors it to `invitations` / `invitation_guests`, pulls guests' answers
 * and views back, and serves the public guest page from `public_invitation()` so a link works on
 * any device. Ids are UUIDs (see `uid()` in live mode); an invitation with a server id is public.
 */
import { deviceToken } from "@/lib/invitations/device";
import { getMode } from "@/lib/demo/mode";
import { routes } from "@/lib/routes";
import { isSupabaseConfigured, supabase } from "@/lib/supabase/client";
import type { Json } from "@/lib/supabase/database.types";
import { getDB, useDataStore } from "../store";
import type { Invitation, InvitationGuest, InvitationRsvp, InvitationView } from "../types";
import { notify } from "../actions/notifications";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isServerId = (id: string | undefined): id is string => !!id && UUID.test(id);

/** The signed-in live account keeps its invitations on the server */
export const invitationsOnServer = (ownerId: string) => isSupabaseConfigured() && getMode() === "live" && isServerId(ownerId);

// ── Mapping ───────────────────────────────────────────────────

type Row = Record<string, unknown>;
const str = (v: unknown) => (typeof v === "string" ? v : "");
const opt = (v: unknown) => (typeof v === "string" && v ? v : undefined);

export function invitationToRow(inv: Invitation) {
  return {
    id: inv.id,
    owner_id: inv.ownerId,
    // the event lives in the planner (local until it moves to the server): not linked yet
    event_id: null,
    template_id: inv.templateId ?? null,
    open_link: inv.openLink !== false,
    style: inv.style,
    occasion: inv.occasion,
    heading: inv.heading ?? "",
    names: (inv.names ?? "").slice(0, 80),
    message: inv.message ?? "",
    date: inv.date || null,
    time: inv.time ?? "",
    venue: (inv.venue ?? "").slice(0, 80),
    address: (inv.address ?? "").slice(0, 120),
    dress_code: inv.dressCode ?? null,
    contact: inv.contact ?? null,
    photo: inv.photo ?? null,
    design: inv.design as unknown as Json,
    created_at: inv.createdAt,
    updated_at: inv.updatedAt,
  };
}

/** opened_at is the server's (set by guests' views), so the owner never overwrites it */
export const guestToRow = (invitationId: string, g: InvitationGuest) => ({
  id: g.id,
  invitation_id: invitationId,
  name: g.name.slice(0, 80) || "—",
  phone: g.phone ?? null,
  group: g.group ?? null,
  seats: Math.min(50, Math.max(1, Math.floor(g.seats || 1))),
  sent_at: g.sentAt ?? null,
  direct: !!g.direct,
});

const guestFromRow = (r: Row): InvitationGuest => ({
  id: str(r.id),
  name: str(r.name),
  phone: opt(r.phone),
  group: opt(r.group),
  seats: Number(r.seats) || 1,
  sentAt: opt(r.sent_at),
  openedAt: opt(r.opened_at),
  direct: r.direct === true || undefined,
});

const rsvpFromRow = (r: Row): InvitationRsvp => ({
  id: str(r.id),
  guestId: opt(r.guest_id),
  name: str(r.name),
  attending: r.attending === true,
  guests: Number(r.guests) || 0,
  note: opt(r.note),
  createdAt: str(r.created_at),
});

/** One answer per invited guest, and per name for answers without a personal link (latest wins) */
export function latestAnswers(rsvps: InvitationRsvp[]): InvitationRsvp[] {
  const seen = new Set<string>();
  return [...rsvps]
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .filter((r) => {
      const key = r.guestId ? `g:${r.guestId}` : `n:${r.name.trim().toLowerCase()}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .reverse();
}

export function invitationFromRow(r: Row, ownerId: string): Invitation {
  const guests = Array.isArray(r.invitation_guests) ? (r.invitation_guests as Row[]).map(guestFromRow) : [];
  const rsvps = Array.isArray(r.invitation_rsvps) ? latestAnswers((r.invitation_rsvps as Row[]).map(rsvpFromRow)) : [];
  const views: InvitationView[] = Array.isArray(r.invitation_views)
    ? (r.invitation_views as Row[]).map((v) => ({ at: str(v.at), guestId: opt(v.guest_id) })).sort((a, b) => a.at.localeCompare(b.at))
    : [];
  return {
    id: str(r.id),
    ownerId,
    templateId: opt(r.template_id),
    openLink: r.open_link !== false,
    style: r.style as Invitation["style"],
    occasion: r.occasion as Invitation["occasion"],
    heading: str(r.heading),
    names: str(r.names),
    message: str(r.message),
    date: str(r.date),
    time: str(r.time),
    venue: str(r.venue),
    address: str(r.address),
    dressCode: opt(r.dress_code),
    contact: opt(r.contact),
    photo: opt(r.photo),
    design: r.design as Invitation["design"],
    rsvps,
    guests,
    views,
    createdAt: str(r.created_at),
    updatedAt: str(r.updated_at),
  };
}

// ── Owner: push ───────────────────────────────────────────────

/** Writes the invitation and its guest list as they are in the local store */
export async function pushInvitation(id: string): Promise<void> {
  const inv = getDB().invitations.find((x) => x.id === id);
  if (!inv) return;
  const db = supabase();
  const { error } = await db.from("invitations").upsert(invitationToRow(inv));
  if (error) throw new Error(`invitation push: ${error.message}`);
  if (inv.guests.length) {
    const { error: e2 } = await db.from("invitation_guests").upsert(inv.guests.map((g) => guestToRow(inv.id, g)));
    if (e2) throw new Error(`guests push: ${e2.message}`);
  }
  // guests removed in the editor
  let del = db.from("invitation_guests").delete().eq("invitation_id", inv.id);
  if (inv.guests.length) del = del.not("id", "in", `(${inv.guests.map((g) => g.id).join(",")})`);
  const { error: e3 } = await del;
  if (e3) throw new Error(`guests cleanup: ${e3.message}`);
  dirty.delete(id);
}

export async function deleteInvitationOnServer(id: string): Promise<void> {
  dirty.delete(id);
  const { error } = await supabase().from("invitations").delete().eq("id", id);
  if (error) throw new Error(`invitation delete: ${error.message}`);
}

// edits in the editor are saved a moment after typing stops
const dirty = new Set<string>();
const timers = new Map<string, ReturnType<typeof setTimeout>>();

function flush(id: string) {
  timers.delete(id);
  pushInvitation(id).catch((e) => console.warn("[invitations] save", e));
}

export function schedulePush(id: string, delay = 800) {
  dirty.add(id);
  const t = timers.get(id);
  if (t) clearTimeout(t);
  timers.set(id, setTimeout(() => flush(id), delay));
}

/** Leaving the page: save what is still waiting */
export function flushPending() {
  for (const [id, t] of timers) {
    clearTimeout(t);
    flush(id);
  }
}
if (typeof window !== "undefined") {
  window.addEventListener("pagehide", flushPending);
  document.addEventListener("visibilitychange", () => document.visibilityState === "hidden" && flushPending());
}

// ── Owner: pull ───────────────────────────────────────────────

let pulling: Promise<void> | null = null;

/** old local id → server id, for an invitation re-numbered while its editor was open */
const renamed = new Map<string, string>();
export const renamedInvitation = (id: string) => renamed.get(id);

/**
 * Loads the owner's invitations with guests, answers and views and merges them into the local store.
 * Local-only invitations of this owner are sent up: old ones with local ids get a server id first.
 */
export function pullInvitations(ownerId: string): Promise<void> {
  if (!invitationsOnServer(ownerId)) return Promise.resolve();
  pulling ??= doPull(ownerId).finally(() => (pulling = null));
  return pulling;
}

async function doPull(ownerId: string) {
  const { data, error } = await supabase()
    .from("invitations")
    .select("*, invitation_guests(*), invitation_rsvps(*), invitation_views(guest_id, at)")
    .eq("owner_id", ownerId);
  if (error) throw new Error(`invitations pull: ${error.message}`);
  const server = new Map((data as Row[]).map((r) => [str(r.id), invitationFromRow(r, ownerId)]));
  const before = new Map(getDB().invitations.filter((i) => i.ownerId === ownerId).map((i) => [i.id, i]));

  // answers that arrived since the last look → the owner's notifications
  for (const [id, s] of server) {
    const local = before.get(id);
    if (!local) continue;
    const known = new Set(local.rsvps.map((r) => r.id));
    for (const r of s.rsvps) {
      if (known.has(r.id)) continue;
      notify(
        ownerId,
        "rsvp",
        r.attending
          ? { ru: `${r.name} придёт${r.guests > 1 ? ` (+${r.guests - 1})` : ""}`, en: `${r.name} is coming${r.guests > 1 ? ` (+${r.guests - 1})` : ""}` }
          : { ru: `${r.name} не сможет прийти`, en: `${r.name} can't come` },
        routes.invitationStats(id),
      );
    }
  }

  useDataStore.getState().update((d) => {
    const mine: Invitation[] = [];
    for (const local of d.invitations.filter((i) => i.ownerId === ownerId)) {
      const s = server.get(local.id);
      if (s) {
        // content: the copy waiting to be saved wins; answers, views and «opened» always come from the server
        const content = dirty.has(local.id) ? local : s;
        const opened = new Map(s.guests.map((g) => [g.id, g.openedAt]));
        mine.push({
          ...content,
          guests: (dirty.has(local.id) ? local.guests : s.guests).map((g) => ({ ...g, openedAt: opened.get(g.id) ?? g.openedAt })),
          rsvps: s.rsvps,
          views: s.views,
        });
        server.delete(local.id);
      } else if (isServerId(local.id)) {
        mine.push(local); // created here, not saved yet → sent below
      } else {
        // made before invitations moved to the server: it gets a server id (its old link only worked on this device)
        const id = crypto.randomUUID();
        renamed.set(local.id, id);
        mine.push({ ...local, id, guests: local.guests.map((g) => ({ ...g, id: crypto.randomUUID() })), rsvps: [], views: [] });
      }
    }
    mine.push(...server.values());
    return { ...d, invitations: [...d.invitations.filter((i) => i.ownerId !== ownerId), ...mine] };
  });

  // created here but never saved (offline, an error) or just given a server id → send them up
  const onServer = new Set((data as Row[]).map((r) => str(r.id)));
  const missing = getDB().invitations.filter((i) => i.ownerId === ownerId && isServerId(i.id) && !onServer.has(i.id));
  await Promise.all(missing.map((i) => pushInvitation(i.id)));
}

// ── Guests (no account) ───────────────────────────────────────

/** Not shown to this visitor: the common link is off («private») or a personal link opened on another device («locked») */
export interface BlockedInvitation {
  blocked: "private" | "locked";
  theme?: { bg?: string; ink?: string; muted?: string };
}

/** The guest page from the server: the invitation and, for a personal link, the guest's name */
export async function fetchPublicInvitation(id: string, guestId?: string): Promise<Invitation | BlockedInvitation | null> {
  if (!isServerId(id) || !isSupabaseConfigured()) return null;
  const { data, error } = await supabase().rpc("public_invitation", {
    p_id: id,
    p_guest: isServerId(guestId) ? guestId : undefined,
    p_device: deviceToken(),
  });
  if (error) throw new Error(`public invitation: ${error.message}`);
  if (!data || typeof data !== "object") return null;
  const r = data as Row;
  if (r.private || r.locked) {
    const design = (r.design ?? {}) as { theme?: BlockedInvitation["theme"] };
    return { blocked: r.locked ? "locked" : "private", theme: design.theme };
  }
  const g = r.guest as Row | null;
  const inv = invitationFromRow(r, "");
  return { ...inv, guests: g ? [{ id: str(g.id), name: str(g.name), seats: 1 }] : [] };
}

export async function submitRsvpOnServer(invitationId: string, rsvp: Omit<InvitationRsvp, "id" | "createdAt">): Promise<string> {
  const { data, error } = await supabase().rpc("submit_rsvp", {
    p_invitation: invitationId,
    p_name: rsvp.name,
    p_attending: rsvp.attending,
    p_guests: rsvp.guests,
    p_note: rsvp.note,
    p_guest: isServerId(rsvp.guestId) ? rsvp.guestId : undefined,
    p_device: deviceToken(),
  });
  if (error) throw new Error(`rsvp: ${error.message}`);
  return String(data);
}

/** The host lets a guest open their personal link on a new phone */
export async function resetGuestDevicesOnServer(guestId: string): Promise<void> {
  const { error } = await supabase().rpc("reset_guest_devices", { p_guest: guestId });
  if (error) throw new Error(`reset devices: ${error.message}`);
}

export async function recordViewOnServer(invitationId: string, guestId?: string): Promise<void> {
  const { error } = await supabase().rpc("record_invitation_view", { p_invitation: invitationId, p_guest: isServerId(guestId) ? guestId : undefined });
  if (error) throw new Error(`view: ${error.message}`);
}
