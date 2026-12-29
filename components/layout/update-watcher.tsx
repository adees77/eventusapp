"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

const BUILD_ID = process.env.NEXT_PUBLIC_BUILD_ID ?? "";
const EVERY_MS = 60_000;
const UpdateAvailable = createContext(false);

export const useUpdateAvailable = () => useContext(UpdateAvailable);
export const reloadApp = () => window.location.reload();

/** Check once for the whole app. Home Screen apps can resume an older page for days. */
export function AppUpdateProvider({ children }: { children: ReactNode }) {
  const [available, setAvailable] = useState(false);

  useEffect(() => {
    if (!BUILD_ID || process.env.NODE_ENV !== "production") return;
    let active = true;
    let request: Promise<boolean> | undefined;
    let stale = false;
    const controller = new AbortController();

    function check(): Promise<boolean> {
      request ??= (async () => {
        const res = await fetch("/api/version", { cache: "no-store", signal: controller.signal });
        if (!res.ok || !active) return stale;
        const { id } = (await res.json()) as { id?: string };
        if (id && active) {
          stale = id !== BUILD_ID;
          setAvailable(stale);
        }
        return stale;
      })().catch(() => stale).finally(() => { request = undefined; });
      return request;
    }

    async function onResume() {
      if (document.visibilityState !== "visible") return;
      const update = await check();
      // The admin panel has no installation control and still updates on resume.
      if (active && update && /^\/admin(?:\/|$)/.test(window.location.pathname)) reloadApp();
    }

    const onShow = (event: PageTransitionEvent) => { if (event.persisted) void onResume(); };
    document.addEventListener("visibilitychange", onResume);
    window.addEventListener("focus", onResume);
    window.addEventListener("pageshow", onShow);
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") void check();
    }, EVERY_MS);
    void check();

    return () => {
      active = false;
      controller.abort();
      document.removeEventListener("visibilitychange", onResume);
      window.removeEventListener("focus", onResume);
      window.removeEventListener("pageshow", onShow);
      clearInterval(timer);
    };
  }, []);

  return <UpdateAvailable.Provider value={available}>{children}</UpdateAvailable.Provider>;
}
