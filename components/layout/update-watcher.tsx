"use client";

import { useEffect } from "react";

const BUILD_ID = process.env.NEXT_PUBLIC_BUILD_ID ?? "";
/** How often an open app asks, besides every return to it */
const EVERY_MS = 10 * 60_000;

/**
 * An app added to the home screen (iOS and Android) is not reloaded when it is opened again: it
 * resumes the page it had, with the code of the day it was loaded. So on every return to the app,
 * and now and then while it is open, ask the server which version is live; when it is newer, reload —
 * at once if the app was just brought back, otherwise the next time it is hidden and shown, so nobody
 * loses what they are typing.
 */
export function useUpdateWatcher() {
  useEffect(() => {
    if (!BUILD_ID || process.env.NODE_ENV !== "production") return;
    let stale = false;
    let asking = false;

    const ask = async () => {
      if (asking) return stale;
      asking = true;
      try {
        const res = await fetch(`/api/version?t=${Date.now()}`, { cache: "no-store" });
        if (res.ok) {
          const { id } = (await res.json()) as { id?: string };
          if (id && id !== BUILD_ID) stale = true;
        }
      } catch {
        /* offline: try again later */
      } finally {
        asking = false;
      }
      return stale;
    };
    const reloadIfStale = async () => {
      if (stale || (await ask())) window.location.reload();
    };

    const onVisible = () => {
      if (document.visibilityState === "visible") void reloadIfStale();
    };
    // a page restored from the back/forward cache is the old page too
    const onShow = (e: PageTransitionEvent) => e.persisted && void reloadIfStale();
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("pageshow", onShow);
    window.addEventListener("focus", onVisible);
    const timer = setInterval(() => void ask(), EVERY_MS);
    void ask();
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("pageshow", onShow);
      window.removeEventListener("focus", onVisible);
      clearInterval(timer);
    };
  }, []);
}
