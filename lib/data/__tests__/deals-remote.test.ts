import { describe, expect, it } from "vitest";
import { bookingFromRow, conversationFromRow, messageFromRow } from "../remote/deals";

const base = {
  id: "b1", offer_id: "o1", vendor_id: "v1", client_id: "c1", event_id: null, date: "2027-01-10", qty: 1, total: 1000,
  prepay_amount: 300, status: "pending", payment_ref: null, note: null, created_at: "2026-12-04T00:00:00Z",
  escrow_state: "none", escrow_amount: 0, held_at: null, client_confirmed_at: null, vendor_confirmed_at: null,
  released_at: null, refunded_at: null, dispute_by: null, dispute_reason: null, dispute_opened_at: null,
  dispute_resolution: null, dispute_resolved_at: null, requested_at: "2026-12-04T01:00:00Z",
} as never;

describe("deals mapping", () => {
  it("a request booking has no escrow and keeps requestedAt", () => {
    const b = bookingFromRow(base);
    expect(b.escrow).toBeUndefined();
    expect(b.requestedAt).toBe("2026-12-04T01:00:00Z");
    expect(b.eventId).toBeUndefined();
  });
  it("read marks go to the client and the vendor's owner", () => {
    const c = conversationFromRow({ id: "x", client_id: "c1", vendor_id: "v1", booking_id: null, created_at: "a", updated_at: "b", client_read_at: "r1", vendor_read_at: "r2", vendors: { owner_id: "u9" } } as never);
    expect(c.readAt).toEqual({ c1: "r1", u9: "r2" });
  });
  it("system messages have the system sender", () => {
    const m = messageFromRow({ id: "m", conversation_id: "x", sender_id: null, text: "booking_requested", created_at: "t", system: true, ai: false, offer_ids: [] } as never);
    expect(m.senderId).toBe("system");
    expect(m.offerIds).toBeUndefined();
  });
});
