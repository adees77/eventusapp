import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/supabase/client", () => ({ isSupabaseConfigured: () => true, supabase: () => ({}) }));
import { guestToRow, invitationFromRow, invitationToRow, isServerId, latestAnswers } from "../remote/invitations";
import type { Invitation } from "../types";

const ID = "6f1c2a3e-0000-4000-8000-0000000000aa";
const inv: Invitation = {
  id: ID,
  ownerId: "6f1c2a3e-0000-4000-8000-000000000001",
  eventId: "e-local",
  style: "classic",
  occasion: "wedding",
  heading: "Той",
  names: "А".repeat(100),
  message: "Келиңиз",
  date: "",
  time: "18:00",
  venue: "Зал",
  address: "Бишкек",
  rsvps: [],
  design: { theme: { id: "t", bg: "#fff", ink: "#000", muted: "#777", accent: "#c90", surface: "#fafafa", display: "serif", body: "sans" }, blocks: [] },
  guests: [{ id: "g1", name: "Айгерим", seats: 2, openedAt: "2026-12-01T00:00:00Z" }],
  views: [],
  createdAt: "2026-12-01T00:00:00Z",
  updatedAt: "2026-12-02T00:00:00Z",
} as Invitation;

describe("invitations on the server", () => {
  it("maps to the table: no date → null, limits kept, the local event is not linked", () => {
    const row = invitationToRow(inv);
    expect(row.date).toBeNull();
    expect(row.names).toHaveLength(80);
    expect(row.event_id).toBeNull();
    expect(row.design).toEqual(inv.design);
  });

  it("never sends «opened» — only guests' views set it", () => {
    expect(guestToRow(ID, inv.guests[0])).not.toHaveProperty("opened_at");
  });

  it("reads a row back with guests, answers and views", () => {
    const back = invitationFromRow(
      {
        ...invitationToRow(inv),
        date: "2027-06-14",
        invitation_guests: [{ id: "g1", name: "Айгерим", seats: 2, opened_at: "2026-12-03T00:00:00Z", direct: false }],
        invitation_rsvps: [{ id: "r1", guest_id: "g1", name: "Айгерим", attending: true, guests: 2, created_at: "2026-12-03T00:00:00Z" }],
        invitation_views: [{ guest_id: "g1", at: "2026-12-03T00:00:00Z" }],
      },
      inv.ownerId,
    );
    expect(back.date).toBe("2027-06-14");
    expect(back.guests[0].openedAt).toBe("2026-12-03T00:00:00Z");
    expect(back.rsvps[0]).toMatchObject({ guestId: "g1", attending: true, guests: 2 });
    expect(back.views).toHaveLength(1);
  });

  it("keeps the latest answer per guest and per name", () => {
    const r = (id: string, name: string, at: string, guestId?: string) => ({ id, name, guestId, attending: true, guests: 1, createdAt: at });
    const out = latestAnswers([r("1", "Азамат", "1"), r("2", "азамат ", "2"), r("3", "Бек", "3", "g"), r("4", "Бек", "4", "g"), r("5", "Бек", "5")]);
    expect(out.map((x) => x.id)).toEqual(["2", "4", "5"]);
  });

  it("treats only UUIDs as server ids", () => {
    expect(isServerId(ID)).toBe(true);
    expect(isServerId("inv-abc")).toBe(false);
    expect(isServerId(undefined)).toBe(false);
  });
});
