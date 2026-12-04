"use client";

/**
 * Reviews, likes, saves, liked vendors and comments on the server (Supabase) for live mode. Read with
 * the catalog (public parts for everyone, the signed-in user's own saves and favorites), written by
 * the actions under RLS: a like or a comment made on one device shows on every other.
 */
import { supabase } from "@/lib/supabase/client";
import { useSession } from "@/lib/session";
import { useDataStore } from "../store";
import type { Favorite, PostComment, PostLike, Review } from "../types";
import { isServerId } from "./invitations";
import { reviewFromRow } from "./moderation";

type Row = Record<string, unknown>;

export const commentFromRow = (c: Row): PostComment => ({
  id: String(c.id),
  postId: String(c.post_id),
  userId: (c.user_id as string | null) ?? undefined,
  author: String(c.author ?? ""),
  text: String(c.text ?? ""),
  createdAt: String(c.created_at),
});

/** Public reviews, comments and likes; the signed-in user's saves and liked vendors */
export async function pullSocial(): Promise<void> {
  const db = supabase();
  const me = useSession.getState().id;
  const mine = isServerId(me);
  const [reviews, comments, likes, saves, favorites] = await Promise.all([
    db.from("reviews").select("*").order("created_at", { ascending: false }).limit(5000),
    db.from("post_comments").select("*").order("created_at").limit(10000),
    db.from("post_likes").select("user_id, post_id").limit(50000),
    mine ? db.from("post_saves").select("user_id, post_id").eq("user_id", me) : Promise.resolve({ data: [], error: null }),
    mine ? db.from("favorites").select("user_id, vendor_id").eq("user_id", me) : Promise.resolve({ data: [], error: null }),
  ]);
  const err = reviews.error ?? comments.error ?? likes.error;
  if (err) throw new Error(`social pull: ${err.message}`);
  const sr: Review[] = (reviews.data ?? []).map((r) => reviewFromRow(r as Row));
  const sc = (comments.data ?? []).map((c) => commentFromRow(c as Row));
  const sl: PostLike[] = (likes.data ?? []).map((l) => ({ userId: l.user_id, postId: l.post_id }));
  const ss: PostLike[] = ((saves.data ?? []) as { user_id: string; post_id: string }[]).map((l) => ({ userId: l.user_id, postId: l.post_id }));
  const sf: Favorite[] = ((favorites.data ?? []) as { user_id: string; vendor_id: string }[]).map((f) => ({ userId: f.user_id, vendorId: f.vendor_id }));

  useDataStore.getState().update((d) => ({
    ...d,
    reviews: [...sr, ...d.reviews.filter((r) => !isServerId(r.id))],
    comments: [...sc, ...d.comments.filter((c) => !isServerId(c.id))],
    likes: [...sl, ...d.likes.filter((l) => !isServerId(l.postId))],
    saved: mine ? [...ss, ...d.saved.filter((l) => l.userId !== me || !isServerId(l.postId))] : d.saved,
    favorites: mine ? [...sf, ...d.favorites.filter((f) => f.userId !== me || !isServerId(f.vendorId))] : d.favorites,
  }));
}

const fail = (what: string, e: { message: string } | null) => {
  if (e) throw new Error(`${what}: ${e.message}`);
};

export async function setLikeOnServer(me: string, postId: string, on: boolean) {
  const q = supabase().from("post_likes");
  const { error } = on ? await q.upsert({ user_id: me, post_id: postId }) : await q.delete().eq("user_id", me).eq("post_id", postId);
  fail("like", error);
}

export async function setSaveOnServer(me: string, postId: string, on: boolean) {
  const q = supabase().from("post_saves");
  const { error } = on ? await q.upsert({ user_id: me, post_id: postId }) : await q.delete().eq("user_id", me).eq("post_id", postId);
  fail("save", error);
}

export async function setFavoriteOnServer(me: string, vendorId: string, on: boolean) {
  const q = supabase().from("favorites");
  const { error } = on ? await q.upsert({ user_id: me, vendor_id: vendorId }) : await q.delete().eq("user_id", me).eq("vendor_id", vendorId);
  fail("favorite", error);
}

export async function addCommentOnServer(me: string, postId: string, author: string, text: string): Promise<PostComment> {
  const { data, error } = await supabase().from("post_comments").insert({ post_id: postId, user_id: me, author, text }).select().single();
  fail("comment", error);
  return commentFromRow(data as Row);
}

export async function deleteCommentOnServer(id: string) {
  const { error } = await supabase().from("post_comments").delete().eq("id", id);
  fail("comment delete", error);
}

export async function leaveReviewOnServer(me: string, input: { vendorId: string; bookingId: string; author: string; rating: number; text: string }): Promise<Review> {
  const { data, error } = await supabase()
    .from("reviews")
    .insert({ vendor_id: input.vendorId, booking_id: input.bookingId, author_id: me, author: input.author, rating: input.rating, text: { ru: input.text, en: input.text } })
    .select()
    .single();
  fail("review", error);
  return reviewFromRow(data as Row);
}

export async function replyToReviewOnServer(reviewId: string, text: string) {
  const { error } = await supabase().rpc("reply_to_review", { p_review: reviewId, p_text: text });
  fail("reply", error);
}

export async function updateProfileOnServer(me: string, patch: { name?: string; city?: string; phone?: string }) {
  const { error } = await supabase().from("profiles").update(patch).eq("id", me);
  fail("profile", error);
}
