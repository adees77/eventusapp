import { describe, expect, it } from "vitest";
import { complaintFromRow, reviewFromRow, settingsFromRow } from "../remote/moderation";

describe("moderation mapping", () => {
  it("settings from the server row; defaults when missing", () => {
    const s = settingsFromRow({ fee_percent: "7.00", hide_prices: false, required_docs: ["passport"], hide_unverified: true });
    expect(s.feePercent).toBe(7);
    expect(s.hidePrices).toBe(false);
    expect(s.requiredDocs).toEqual(["passport"]);
    expect(s.hideUnverified).toBe(true);
    expect(settingsFromRow(null).hidePrices).toBe(true);
  });
  it("complaints and reviews", () => {
    const c = complaintFromRow({ id: "1", author_id: "a", target: "post", target_id: "p", vendor_id: "v", reason: "spam", status: "open", created_at: "t", resolution: null });
    expect(c.resolution).toBeUndefined();
    const r = reviewFromRow({ id: "r", vendor_id: "v", author: "A", rating: 2, text: { ru: "плохо", en: "" }, date: "2026-12-01", reply_text: null, hidden: true });
    expect(r.text.en).toBe("плохо");
    expect(r.reply).toBeUndefined();
    expect(r.hidden).toBe(true);
  });
});
