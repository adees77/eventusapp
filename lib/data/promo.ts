/**
 * «Особые предложения» — the slot for paid placement and, later, targeting. Today the admin marks a
 * vendor `promoted`; the feed shows only those, ordered by how well they fit the viewer. Targeting rules
 * (category, city, event date, budget) plug in here without touching the feed screens: the audience is
 * computed once per request from what the client already told us (events, planner city), never from
 * personal data sent anywhere.
 */
import type { Actor } from "./policies";
import type { CategoryId, DB, Vendor } from "./types";

export interface Audience {
  /** categories the client still has to book for upcoming events */
  needs: Set<string>;
  /** the client's city (from their events), if known */
  city?: string;
}

/** A future campaign could carry its own targeting; for now a promoted vendor targets everyone */
export interface PromoTargeting {
  categories?: CategoryId[];
  cities?: string[];
}

export const isPromoted = (v: Vendor) => !!v.promoted && !v.hidden;

export function audienceOf(db: DB, actor: Actor | null, needs: Set<string>): Audience {
  const city = actor?.role === "client" ? db.events.find((e) => e.clientId === actor.id && e.city)?.city : undefined;
  return { needs, city };
}

/** Relevance of a promoted post to the viewer: what they still need, their city, then quality */
export function promoScore(i: { vendor: Vendor; post: { category: string } }, a: Audience, targeting?: PromoTargeting): number {
  const cats = [i.vendor.category, ...(i.vendor.extraCategories ?? [])];
  let s = i.vendor.rating;
  if (cats.some((c) => a.needs.has(c)) || a.needs.has(i.post.category)) s += 3;
  if (a.city && i.vendor.city === a.city) s += 1.5;
  if (i.vendor.verified) s += 0.5;
  if (targeting?.categories?.length && !targeting.categories.some((c) => a.needs.has(c))) s -= 2;
  if (targeting?.cities?.length && a.city && !targeting.cities.includes(a.city)) s -= 2;
  return s;
}
