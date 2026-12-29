"use client";

/**
 * The bridge that keeps a real account recognisable before stage 4 moves all
 * data to Supabase: the outcome of onboarding is written to the server (the
 * same RPCs the backend already has), and on sign-in in a new browser, on a
 * phone or after cleared site data, the account is read back from there — so a
 * returning user is never sent through onboarding again.
 *
 * The first-time role choice is saved before entering the app. Legacy account
 * mirroring can be retried on the next sign-in.
 */
import { getMode } from "@/lib/demo/mode";
import type { Json } from "@/lib/supabase/database.types";
import { isSupabaseConfigured, supabase } from "@/lib/supabase/client";
import type { ChecklistItem, EventItem, LText, Offer, Post, Role, Vendor } from "./types";
import { offerFromRow, postFromRow, vendorFromRow } from "./remote/catalog";
import { uploadPhoto, uploadPhotos } from "./remote/media";

/** Real accounts in live mode: the only case where the server knows this user */
export const remoteAccounts = () => getMode() === "live" && isSupabaseConfigured();

export interface VendorSignUpResult {
  vendorId: string;
  slug: string;
  offerId?: string;
  postId?: string;
  /** the photos as uploaded to Storage, in the order given */
  photos: Record<string, string>;
}

export async function pushClientOnboarding(input: {
  name: string;
  city: string;
  event: { title: string; date: string; guests: number; budget: number };
  checklist: ChecklistItem[];
}) {
  if (!remoteAccounts()) return;
  try {
    const { error } = await supabase().rpc("complete_client_onboarding", { p: input as unknown as Json });
    if (error) console.warn("[remote] client onboarding", error.message);
  } catch (e) {
    console.warn("[remote] client onboarding", e);
  }
}

export async function pushClientSignup() {
  if (!remoteAccounts()) return;
  const { error } = await supabase().rpc("complete_client_onboarding", { p: { skipEvent: true } });
  if (error) throw error;
}

export async function pushCabinetRole(role: "client" | "vendor") {
  if (!remoteAccounts()) return;
  const { error } = await supabase().rpc("set_cabinet_role", { p_role: role });
  if (error) throw error;
}

/** Photos picked on the device are uploaded to Storage first, so the server copy has them too */
export async function pushVendorSignUp(input: {
  ownerName: string;
  vendor: Vendor;
  offer?: { title: string; price: number; unit: LText };
}): Promise<VendorSignUpResult | null> {
  if (!remoteAccounts()) return null;
  const v = input.vendor;
  const portfolio = await uploadPhotos(v.portfolio, v.ownerId);
  const cover = v.cover === v.portfolio[0] ? portfolio[0] : v.cover ? await uploadPhoto(v.cover, v.ownerId) : "";
  const photos: Record<string, string> = {};
  v.portfolio.forEach((p, i) => portfolio[i] && (photos[p] = portfolio[i]));
  if (cover) photos[v.cover] = cover;
  const p = {
    ownerName: input.ownerName,
    name: v.name,
    category: v.category,
    city: v.city,
    phone: v.phone,
    tagline: v.tagline.ru,
    specs: v.specs ?? {},
    photos: portfolio.slice(0, 10),
    portfolio,
    cover: cover || portfolio[0] || "",
    offer: input.offer,
  };
  const { data, error } = await supabase().rpc("sign_up_vendor", { p: p as unknown as Json });
  if (error) throw error;
  const r = (data ?? {}) as { vendorId?: string; slug?: string; offerId?: string | null; postId?: string | null };
  if (!r.vendorId || !r.slug) throw new Error("Vendor sign-up did not return a vendor");
  return { vendorId: r.vendorId, slug: r.slug, offerId: r.offerId ?? undefined, postId: r.postId ?? undefined, photos };
}

/** What the server knows about an account, in local shapes */
export interface RemoteAccount {
  role: Role;
  name: string;
  phone?: string;
  city?: string;
  onboardedAt?: string;
  events: EventItem[];
  vendor?: Vendor;
  offers: Offer[];
  posts: Post[];
}


/**
 * The account as the server has it; "onboarding" → the server has not seen it
 * finish onboarding yet; null → no answer (not a real account, offline).
 */
export async function pullAccount(userId: string): Promise<RemoteAccount | "onboarding" | null> {
  if (!remoteAccounts()) return null;
  const db = supabase();
  const { data: profile, error } = await db.from("profiles").select("*").eq("id", userId).maybeSingle();
  if (error || !profile) return null;
  if (profile.needs_onboarding) return "onboarding";

  const { data: events } = await db.from("events").select("*").eq("client_id", userId).order("date");
  const account: RemoteAccount = {
    role: profile.role,
    name: profile.name,
    phone: profile.phone ?? undefined,
    city: profile.city ?? undefined,
    onboardedAt: profile.onboarded_at ?? undefined,
    events: (events ?? []).map((e) => ({
      id: e.id,
      clientId: e.client_id,
      title: e.title,
      date: e.date,
      city: e.city,
      guests: e.guests,
      budget: e.budget,
      checklist: Array.isArray(e.checklist) ? (e.checklist as unknown as ChecklistItem[]) : [],
      createdAt: e.created_at,
    })),
    offers: [],
    posts: [],
  };

  if (profile.role !== "admin") {
    const { data: v, error: vendorError } = await db.from("vendors").select("*").eq("owner_id", userId).maybeSingle();
    if (vendorError && profile.role === "vendor") return null;
    if (v) {
      account.vendor = vendorFromRow(v);
      const [{ data: offers }, { data: posts }] = await Promise.all([
        db.from("offers").select("*").eq("vendor_id", v.id),
        db.from("posts").select("*").eq("vendor_id", v.id),
      ]);
      account.offers = (offers ?? []).map(offerFromRow);
      account.posts = (posts ?? []).map(postFromRow);
    }
  }
  return account;
}
