"use client";

/**
 * Photos of live accounts go to Supabase Storage (bucket `media`, migration …_media_bucket.sql):
 * a data URL picked on the device is uploaded under `<auth.uid()>/…` and replaced by its public link.
 * Links (Unsplash, already uploaded) pass through untouched.
 */
import { supabase } from "@/lib/supabase/client";

const isDataUrl = (s: string) => s.startsWith("data:image/");

async function upload(dataUrl: string, userId: string): Promise<string> {
  const blob = await (await fetch(dataUrl)).blob();
  const ext = blob.type === "image/png" ? "png" : blob.type === "image/webp" ? "webp" : "jpg";
  const path = `${userId}/${crypto.randomUUID()}.${ext}`;
  const bucket = supabase().storage.from("media");
  const { error } = await bucket.upload(path, blob, { contentType: blob.type || "image/jpeg", cacheControl: "31536000" });
  if (error) throw new Error(`photo upload: ${error.message}`);
  return bucket.getPublicUrl(path).data.publicUrl;
}

const done = new Map<string, Promise<string>>();

/** The same photo is uploaded once, however many places use it (cover, portfolio, offer, post) */
export function uploadPhoto(photo: string, userId: string): Promise<string> {
  if (!isDataUrl(photo)) return Promise.resolve(photo);
  let p = done.get(photo);
  if (!p) {
    p = upload(photo, userId);
    done.set(photo, p);
    p.catch(() => done.delete(photo));
  }
  return p;
}

export const uploadPhotos = (photos: string[], userId: string) => Promise.all(photos.map((p) => uploadPhoto(p, userId)));

export const hasLocalPhotos = (photos: (string | undefined)[]) => photos.some((p) => !!p && isDataUrl(p));
