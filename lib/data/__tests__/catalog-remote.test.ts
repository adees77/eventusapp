import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/supabase/client", () => ({ isSupabaseConfigured: () => true, supabase: () => ({}) }));
import { offerFromRow, offerRow, postRow, vendorFromRow, vendorPatchRow } from "../remote/catalog";

const V = "6f1c2a3e-0000-4000-8000-0000000000v1".replace("v1", "01");
const vendorRow = {
  id: V, owner_id: "6f1c2a3e-0000-4000-8000-000000000002", slug: "aigerim-foto-1a2b", name: "Айгерим Фото", category: "photo", city: "bishkek",
  tagline: { ru: "Свадьбы", en: "" }, description: { ru: "", en: "" }, rating: "4.8", reviews_count: 3, verified: false, hidden: false,
  prepay_percent: 30, ai_assistant: true, cover: "https://x/c.jpg", portfolio: ["https://x/1.jpg"], phone: "+996", instagram: null,
  years_on_market: 2, response_minutes: 30, specs: {}, orders_base: 0, verification_state: "pending", verification_requested_at: "2026-12-01T00:00:00Z",
  verification_note: null, verification_reviewed_at: null, created_at: "2026-12-01T00:00:00Z",
};

describe("catalog on the server", () => {
  it("reads a vendor row, with a pending verification and an English fallback", () => {
    const v = vendorFromRow(vendorRow as never);
    expect(v.rating).toBe(4.8);
    expect(v.tagline.en).toBe("Свадьбы");
    expect(v.verification?.state).toBe("pending");
  });

  it("writes only the fields an owner may change", () => {
    const row = vendorPatchRow({ ...vendorFromRow(vendorRow as never), prepayPercent: 140, verified: true, hidden: true });
    expect(row).not.toHaveProperty("prepay_percent");
    expect(row).not.toHaveProperty("verified");
    expect(row).not.toHaveProperty("hidden");
    expect(row).not.toHaveProperty("owner_id");
  });

  it("keeps offers and posts within the table's limits", () => {
    const o = offerFromRow({ id: "o", vendor_id: V, title: { ru: "Съёмка" }, description: null, price: 100, unit: { ru: "час" }, total_units: 1, max_per_booking: null, capacity: null, photos: [], premium: false, active: true, created_at: "" } as never);
    expect(offerRow({ ...o, totalUnits: 0, price: -5 })).toMatchObject({ total_units: 1, price: 0 });
    const p = postRow({ id: "p", vendorId: V, photos: Array(12).fill("https://x"), caption: { ru: "a", en: "" }, category: "photo", offerId: "o-local", baseLikes: 0, ratio: 9, createdAt: "" });
    expect(p.photos).toHaveLength(10);
    expect(p.offer_id).toBeNull();
    expect(p.ratio).toBe(2.5);
  });
});
