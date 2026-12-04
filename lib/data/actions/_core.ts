"use client";

/** Shared helpers for the action modules (ids, timestamps, the store writer, the acting user). */
import { getMode } from "@/lib/demo/mode";
import { useSession } from "@/lib/session";
import type { Actor } from "../policies";
import { useDataStore } from "../store";

/** Live data moves to Supabase, so its ids are UUIDs like the server's; the demo keeps short readable ones */
export const uid = (p: string) =>
  getMode() === "live" && typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${p}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
export const now = () => new Date().toISOString();
export const update = useDataStore.getState().update;

let override: Actor | null = null;

/**
 * Who performs the action. Actions never take the user as a parameter: in the demo it is
 * this tab's session, with Supabase it is `auth.uid()` — the caller cannot pick it.
 */
export function currentActor(): Actor {
  if (override) return override;
  const { id, role } = useSession.getState();
  return { id, role };
}

/**
 * Runs `fn` as another user — for tests and for steps that must act under a fixed role.
 * Awaits `fn`, so the override holds across the action's awaits; don't run two at once.
 */
export async function asActor<T>(actor: Actor, fn: () => T | Promise<T>): Promise<T> {
  const prev = override;
  override = actor;
  try {
    return await fn();
  } finally {
    override = prev;
  }
}
