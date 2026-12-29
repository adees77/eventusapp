"use client";

/**
 * The browser Supabase client. Uses the publishable key: it is meant to be public, every row is
 * protected by RLS (supabase/migrations). Server-only keys never go here.
 *
 * Not configured (no env, e.g. in tests) → `isSupabaseConfigured()` is false and live sign-in falls
 * back to the in-browser imitation (lib/auth/store.ts).
 */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import {
  createBrowserClient,
  createChunks,
  DEFAULT_COOKIE_OPTIONS,
  isChunkLike,
  parseCookieHeader,
  serializeCookieHeader,
} from "@supabase/ssr";
import { safeStorage } from "@/lib/utils";
import type { Database } from "./database.types";

const URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

export const isSupabaseConfigured = () => !!URL && !!KEY;

let client: SupabaseClient<Database> | null = null;
const LEGACY_STORAGE_KEY = "eventus-supabase-auth";

/** iOS copies cookies when creating a Home Screen app. Carry over sign-ins and pending PKCE redirects from older builds. */
function moveLegacySession(name: string, secure: boolean): boolean {
  const storage = safeStorage("localStorage");
  const options = { ...DEFAULT_COOKIE_OPTIONS, secure };
  const keys = [LEGACY_STORAGE_KEY];
  for (let index = 0; index < storage.length; index++) {
    const key = storage.key(index);
    if (key?.startsWith(LEGACY_STORAGE_KEY + "-") && key.endsWith("-code-verifier")) keys.push(key);
  }
  const written: string[] = [];
  for (const oldKey of keys) {
    const value = storage.getItem(oldKey);
    if (!value) continue;
    const key = name + oldKey.slice(LEGACY_STORAGE_KEY.length);
    if (!parseCookieHeader(document.cookie).some((cookie) => isChunkLike(cookie.name, key))) {
      const chunks = createChunks(key, value);
      for (const chunk of chunks) {
        document.cookie = serializeCookieHeader(chunk.name, chunk.value, options);
        written.push(chunk.name);
      }
      const current = new Map(parseCookieHeader(document.cookie).map((cookie) => [cookie.name, cookie.value]));
      if (!chunks.every((chunk) => current.get(chunk.name) === chunk.value)) {
        for (const cookie of written) document.cookie = serializeCookieHeader(cookie, "", { ...options, maxAge: 0 });
        return false;
      }
    }
  }
  for (const key of keys) storage.removeItem(key);
  return true;
}

export function supabase(): SupabaseClient<Database> {
  if (!URL || !KEY) throw new Error("Supabase is not configured (NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY)");
  if (client) return client;
  const browser = typeof window !== "undefined";
  const secure = browser && window.location.protocol === "https:";
  const name = secure ? "__Host-eventus-supabase-auth" : LEGACY_STORAGE_KEY;
  if (browser && moveLegacySession(name, secure)) {
    client = createBrowserClient<Database>(URL, KEY, {
      cookieOptions: { name, secure },
      cookieEncoding: "raw",
    });
  } else {
    client = createClient<Database>(URL, KEY, {
      auth: {
        flowType: "pkce",
        persistSession: browser,
        autoRefreshToken: browser,
        detectSessionInUrl: browser,
        storageKey: LEGACY_STORAGE_KEY,
      },
    });
  }
  return client;
}
