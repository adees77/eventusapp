/**
 * Feed queries: posts ranked like a social feed, filtered with the same
 * vendor filters as the catalog search (so the AI tools and the feed agree).
 */
import { hash } from "./availability";
import { can, isFinishedDeal, isVendorOwnerBlocked, type Actor } from "./policies";
import { searchVendors, type VendorFilters } from "./queries";
import type { DB, Post, Vendor } from "./types";
import { audienceOf, promoScore } from "./promo";

export interface FeedFilters extends VendorFilters {
  /** «Особые предложения»: selected posts, most relevant to this client first */
  tab?: "foryou" | "special";
}

export interface FeedItem {
  post: Post;
  vendor: Vendor;
  likes: number;
  comments: number;
  liked: boolean;
  saved: boolean;
}

/** A client's feed is based on the city saved in their profile. */
export function clientFeedCity(db: Pick<DB, "users">, actor: Actor | null) {
  return actor?.role === "client" ? db.users.find((u) => u.id === actor.id)?.city : undefined;
}

export const likeCount = (db: Pick<DB, "likes">, post: Post) => post.baseLikes + db.likes.filter((l) => l.postId === post.id).length;

export function feedItem(db: DB, post: Post, actor: Actor | null): FeedItem | null {
  const vendor = db.vendors.find((v) => v.id === post.vendorId);
  if (!vendor || !can.viewVendor(actor, vendor, isVendorOwnerBlocked(db, vendor))) return null;
  return {
    post,
    vendor,
    likes: likeCount(db, post),
    comments: db.comments.filter((c) => c.postId === post.id).length,
    liked: !!actor && db.likes.some((l) => l.userId === actor.id && l.postId === post.id),
    saved: !!actor && db.saved.some((l) => l.userId === actor.id && l.postId === post.id),
  };
}

/** Categories the client still needs for upcoming events → boosted in "for you" */
function interests(db: DB, actor: Actor | null): Set<string> {
  if (!actor || actor.role !== "client") return new Set();
  return new Set(
    db.events
      .filter((e) => e.clientId === actor.id)
      .flatMap((e) => e.checklist.filter((c) => !c.done && c.category).map((c) => c.category!)),
  );
}

export function searchPosts(db: DB, f: FeedFilters, actor: Actor | null, now = Date.now()): FeedItem[] {
  const city = clientFeedCity(db, actor);
  if (actor?.role === "client" && (!city || (f.city && f.city !== city))) return [];
  const vendorFilterActive = Boolean(f.category || f.city || f.date || f.budgetMax || f.guests);
  const q = f.query?.trim().toLowerCase();
  // the vendor set that passes the structured filters (query handled below so captions count too)
  const vendors = searchVendors(db, { ...f, city: city ?? f.city, query: null, onlyAvailable: !!f.date }, actor, f.tab === "special");
  const allowed = new Map(vendors.map((r) => [r.vendor.id, r]));
  const boost = interests(db, actor);

  let posts = db.posts.filter((p) => !p.hidden && allowed.has(p.vendorId));
  if (f.tab === "special") posts = posts.filter((p) => p.promoted && !allowed.get(p.vendorId)!.vendor.hidden);
  if (q) {
    posts = posts.filter((p) => {
      const v = allowed.get(p.vendorId)!.vendor;
      const cat = db.categories.find((c) => c.id === p.category);
      return `${v.name} ${v.tagline.ru} ${v.tagline.en} ${p.caption.ru} ${p.caption.en} ${cat?.name.ru} ${cat?.name.en}`
        .toLowerCase()
        .includes(q);
    });
  }

  const items = posts.flatMap((p) => feedItem(db, p, actor) ?? []);
  if (f.tab === "special") {
    const audience = audienceOf(db, actor, boost);
    return spread(items.sort((a, b) => promoScore(b, audience) - promoScore(a, audience) || b.post.createdAt.localeCompare(a.post.createdAt)));
  }
  const sort = f.sort ?? "rating";
  if (vendorFilterActive && sort !== "rating") {
    const price = (id: string) => allowed.get(id)?.minPrice ?? 0;
    return items.sort((a, b) => (sort === "priceAsc" ? price(a.vendor.id) - price(b.vendor.id) : price(b.vendor.id) - price(a.vendor.id)));
  }
  // social ranking: freshness + popularity + quality + personal interest, with a stable shuffle
  const score = (i: FeedItem) => {
    const ageDays = (now - Date.parse(i.post.createdAt)) / 86400000;
    return (
      Math.log10(i.likes + 10) * 2 +
      i.vendor.rating +
      (i.vendor.verified ? 0.4 : 0) +
      (boost.has(i.post.category) ? 1.2 : 0) -
      ageDays / 20 +
      (hash(i.post.id) % 100) / 60
    );
  };
  return spread(
    items
      .map((i) => ({ i, s: score(i) }))
      .sort((a, b) => b.s - a.s)
      .map(({ i }) => i),
  );
}

/** Keeps the same vendor from appearing in a row: pulls the next different one forward (window of 4) */
function spread(items: FeedItem[], gap = 4): FeedItem[] {
  const rest = [...items];
  const out: FeedItem[] = [];
  while (rest.length) {
    const recent = new Set(out.slice(-gap).map((x) => x.vendor.id));
    const k = rest.findIndex((x) => !recent.has(x.vendor.id));
    out.push(rest.splice(k === -1 ? 0 : k, 1)[0]);
  }
  return out;
}

/**
 * What you scroll through after opening a post: the opened one first, then the
 * posts that follow it in the list it was opened from, then the ones before it.
 */
export function viewerSequence(order: string[], openedId: string): string[] {
  const i = order.indexOf(openedId);
  if (i === -1) return [openedId, ...order];
  return [...order.slice(i), ...order.slice(0, i)];
}


/** Orders a vendor has done: history before EVENTUS plus deals completed on the platform */
export function ordersDone(db: Pick<DB, "bookings">, vendor: Pick<Vendor, "id" | "ordersBase">) {
  return (
    (vendor.ordersBase ?? 0) +
    db.bookings.filter((b) => b.vendorId === vendor.id && isFinishedDeal(b)).length
  );
}

/** A client's finished booking with this vendor that has no review yet → they may rate it */
export function reviewableBooking(db: Pick<DB, "bookings" | "reviews">, clientId: string, vendorId: string) {
  return db.bookings.find(
    (b) =>
      b.clientId === clientId &&
      b.vendorId === vendorId &&
      isFinishedDeal(b) &&
      !db.reviews.some((r) => r.bookingId === b.id),
  );
}

/** Has this client ever had a finished deal with the vendor (and so may comment and review) */
export function hadDealWith(db: Pick<DB, "bookings">, clientId: string, vendorId: string) {
  return db.bookings.some((b) => b.clientId === clientId && b.vendorId === vendorId && isFinishedDeal(b));
}

/** Posts like this one (same category, nearby vendors first), for «show similar» in the viewer */
export function similarPosts(db: DB, post: Post, exclude: Set<string>, city?: string): string[] {
  const vendor = db.vendors.find((v) => v.id === post.vendorId);
  const visible = new Map(db.vendors
    .filter((v) => (!city || v.city === city) && can.viewVendor(null, v, isVendorOwnerBlocked(db, v)))
    .map((v) => [v.id, v]));
  return db.posts
    .filter((p) => !p.hidden && !exclude.has(p.id) && p.category === post.category && visible.has(p.vendorId))
    .map((p) => {
      const v = visible.get(p.vendorId);
      const s = (v && vendor && v.city === vendor.city ? 2 : 0) + (p.vendorId !== post.vendorId ? 1 : 0) + Math.log10(likeCount(db, p) + 10);
      return { id: p.id, s };
    })
    .sort((a, b) => b.s - a.s)
    .map((x) => x.id);
}
