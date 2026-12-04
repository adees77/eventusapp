import { describe, expect, it } from "vitest";
import { isFinishedDeal } from "../policies";

describe("isFinishedDeal", () => {
  it("counts completed and paid-out deals", () => {
    expect(isFinishedDeal({ status: "completed" })).toBe(true);
    expect(isFinishedDeal({ status: "confirmed", escrow: { state: "released", amount: 1, heldAt: "" } })).toBe(true);
  });
  it("never counts a cancelled booking, even after the payout", () => {
    expect(isFinishedDeal({ status: "cancelled", escrow: { state: "released", amount: 1, heldAt: "" } })).toBe(false);
  });
  it("does not count held or pending money", () => {
    expect(isFinishedDeal({ status: "prepaid", escrow: { state: "held", amount: 1, heldAt: "" } })).toBe(false);
    expect(isFinishedDeal({ status: "pending" })).toBe(false);
  });
});

describe("booking requests without online payment", () => {
  it("a request keeps holding the date after the 15-minute payment window", async () => {
    const { holdsInventory, PENDING_HOLD_MS } = await import("../availability");
    const createdAt = new Date(0).toISOString();
    const later = PENDING_HOLD_MS + 60_000;
    const base = { id: "b", offerId: "o", vendorId: "v", clientId: "c", date: "2027-06-14", qty: 1, total: 1, prepayAmount: 0, status: "pending" as const, createdAt };
    expect(holdsInventory(base, later)).toBe(false);
    expect(holdsInventory({ ...base, requestedAt: createdAt }, later)).toBe(true);
  });
});
