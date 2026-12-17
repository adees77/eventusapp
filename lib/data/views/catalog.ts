"use client";

/** Platform reference data: categories and settings. Supabase: public tables, cached. */
import { useEffect } from "react";
import { getDB, useDB } from "../store";
import { catalogOnServer, pullCatalog } from "../remote/catalog";
import type { CategoryId, DB } from "../types";
import { feeRuleFor } from "@/lib/payments/escrow";
import { useI18n } from "@/lib/i18n";

export const selectCategories = (db: Pick<DB, "categories">) => [...db.categories].sort((a, b) => a.order - b.order);
export const useCategories = () => useDB(selectCategories);
export const useCategory = (id?: CategoryId) => useDB((db) => db.categories.find((c) => c.id === id));

export const usePlatformSettings = () => useDB((db) => db.settings);
/** Prices are hidden from clients until they ask in the chat (the vendor and admins still see them) */
export const usePricesHidden = () => useDB((db) => !!db.settings.hidePrices);
/** Non-reactive read, e.g. to seed a form once */
export const readPlatformSettings = () => getDB().settings;

/** How many vendors each category has (admin settings) */
export const useCategoryVendorCounts = () =>
  useDB((db) => Object.fromEntries(db.categories.map((c) => [c.id, db.vendors.filter((v) => v.category === c.id).length])) as Record<CategoryId, number>);

/**
 * Live mode: the catalog (vendors, offers, posts) comes from the server — on open, when the tab
 * comes back and every 2 minutes while it is on screen. `key` re-pulls after sign-in or a mode switch.
 */
export function useCatalogSync(key: string, enabled = true) {
  useEffect(() => {
    if (!enabled || !catalogOnServer()) return;
    const pull = () => void pullCatalog().catch((e) => console.warn("[catalog] sync", e));
    pull();
    const onVisible = () => document.visibilityState === "visible" && pull();
    document.addEventListener("visibilitychange", onVisible);
    const timer = setInterval(() => document.visibilityState === "visible" && pull(), 120_000);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      clearInterval(timer);
    };
  }, [key, enabled]);
}

/** The platform fee for a vendor's deals as a label: «1 500 сом» (fixed by category) or «5%» (old model) */
export function useFeeLabel(vendorId: string | undefined) {
  const { money } = useI18n();
  // a primitive from the selector: an object would be a new reference on every store change
  const rule = useDB((db) => {
    const r = feeRuleFor(db.settings, db.vendors.find((v) => v.id === vendorId)?.category);
    return typeof r === "number" ? `p:${r}` : `f:${r.fixed}`;
  });
  const n = Number(rule.slice(2));
  return rule.startsWith("p:") ? `${n}%` : money(n);
}
