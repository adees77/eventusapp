"use client";

import { Bell, BellOff } from "lucide-react";
import { useEffect, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/auth/store";
import { liveAccessToken } from "@/lib/auth/supabase";
import { useIsDemo } from "@/lib/demo/mode";
import { translate, useI18n } from "@/lib/i18n";
import type { Locale } from "@/lib/data/types";
import { isInstalledApp } from "@/lib/pwa";
import { routes } from "@/lib/routes";
import { cn } from "@/lib/utils";

type Setup = {
  registration: ServiceWorkerRegistration;
  publicKey: string;
  enabled: boolean;
};
type ErrorState = "install" | "unavailable" | "denied" | "failed";

function onAppleMobile() {
  return /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (/Mac/.test(navigator.platform) && navigator.maxTouchPoints > 1);
}

function applicationServerKey(key: string) {
  const normalized = key.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(key.length / 4) * 4, "=");
  return Uint8Array.from(atob(normalized), (byte) => byte.charCodeAt(0));
}

async function preference(data: object, token: string) {
  const res = await fetch("/api/push", {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
  if (!res.ok) throw new Error("Push preference failed");
  return (await res.json() as { enabled: boolean }).enabled;
}

const PREFERENCE_CHANGED = "eventus:push-preference-changed";

export function NotificationSetup({ placement = "panel", compact = false, assistantLocale }: {
  placement?: "panel" | "header" | "assistant";
  compact?: boolean;
  assistantLocale?: Locale;
}) {
  const { t, locale } = useI18n();
  const userId = useAuth((s) => s.userId);
  const demo = useIsDemo();
  const [setup, setSetup] = useState<Setup | null>(null);
  const [error, setError] = useState<ErrorState | null>(null);
  const [busy, setBusy] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!userId || demo) return;
    let active = true;
    async function prepare() {
      if (onAppleMobile() && !isInstalledApp()) return setError("install");
      if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) return setError("unavailable");
      if (Notification.permission === "denied") return setError("denied");
      const token = await liveAccessToken();
      if (!token) throw new Error("Sign-in missing");
      await navigator.serviceWorker.register("/push-worker.js");
      const [registration, res] = await Promise.all([
        navigator.serviceWorker.ready,
        fetch("/api/push", { headers: { Authorization: `Bearer ${token}` } }),
      ]);
      if (!res.ok) throw new Error("Push setup unavailable");
      const { publicKey } = await res.json() as { publicKey: string };
      const existing = await registration.pushManager.getSubscription();
      const enabled = existing ? await preference({ action: "status", endpoint: existing.endpoint }, token) : false;
      if (active) {
        setSetup({ registration, publicKey, enabled });
        setError(null);
      }
    }
    const refresh = () => { void prepare().catch(() => { if (active) setError("failed"); }); };
    refresh();
    window.addEventListener(PREFERENCE_CHANGED, refresh);
    return () => {
      active = false;
      window.removeEventListener(PREFERENCE_CHANGED, refresh);
    };
  }, [attempt, demo, userId]);

  async function toggle() {
    if (!setup || busy) return;
    setBusy(true);
    setError(null);
    try {
      if (setup.enabled) {
        const subscription = await setup.registration.pushManager.getSubscription();
        const token = await liveAccessToken();
        if (!token) throw new Error("Sign-in missing");
        if (subscription) {
          await preference({ action: "disable", endpoint: subscription.endpoint }, token);
          await subscription.unsubscribe();
        }
        setSetup({ ...setup, enabled: false });
        window.dispatchEvent(new Event(PREFERENCE_CHANGED));
        return;
      }
      // Subscribe directly from the click so WebKit can show the permission dialog.
      const subscription = await setup.registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: applicationServerKey(setup.publicKey),
      });
      const token = await liveAccessToken();
      if (!token) throw new Error("Sign-in missing");
      const keys = subscription.toJSON().keys;
      const enabled = await preference({
        action: "enable", endpoint: subscription.endpoint, p256dh: keys?.p256dh, auth: keys?.auth, locale,
      }, token);
      if (!enabled) throw new Error("Subscription was not saved");
      setSetup({ ...setup, enabled });
      window.dispatchEvent(new Event(PREFERENCE_CHANGED));
    } catch {
      setError(Notification.permission === "denied" ? "denied" : "failed");
    } finally {
      setBusy(false);
    }
  }

  if (placement !== "panel") {
    if (!userId || demo || setup?.enabled || (!setup && error !== "denied" && error !== "install") || error === "unavailable") return null;
    const enable = error === "denied" || error === "install" ? (
      <Link href={routes.install} className="inline-flex h-9 items-center gap-1.5 rounded-full px-2 text-sm text-primary" aria-label={t("install.pushEnable")}>
        <Bell className="size-4" />
        <span className={cn(compact && "hidden sm:inline")}>{t("install.pushEnable")}</span>
      </Link>
    ) : (
      <Button type="button" variant={placement === "header" ? "outline" : "sun"}
        className={cn("h-9 shrink-0", compact && "max-sm:w-9 max-sm:px-0")}
        title={t("install.pushEnable")} aria-label={t("install.pushEnable")} pending={busy} onClick={() => void toggle()}>
        <Bell />
        <span className={cn(compact && "hidden sm:inline")}>{t("install.pushEnable")}</span>
      </Button>
    );
    if (placement === "header") return enable;
    return (
      <div className="mt-2 flex flex-wrap items-center gap-2 rounded-2xl bg-card p-3">
        <p className="flex-1 text-xs text-text-secondary">{translate(assistantLocale ?? locale, "vassist.pushRecommendation")}</p>
        {enable}
      </div>
    );
  }

  return (
    <section className="rounded-2xl border border-border bg-muted/40 p-3">
      <h2 className="text-sm font-medium">{t("install.pushTitle")}</h2>
      <p className="mt-1 text-xs leading-relaxed text-text-secondary">{t("install.pushAbout")}</p>
      {!userId ? (
        <Link href={routes.welcome} className="mt-2 inline-block text-sm font-medium text-primary hover:underline">{t("install.pushSignIn")}</Link>
      ) : demo ? (
        <p className="mt-2 text-xs text-text-secondary">{t("install.pushSignIn")}</p>
      ) : (
        <>
          {error && <p role="status" className="mt-2 text-xs text-text-secondary">{t(`install.pushError.${error}`)}</p>}
          {setup && error !== "denied" ? (
            <Button type="button" variant={setup.enabled ? "outline" : "sun"} className="mt-2 min-h-9" pending={busy} onClick={() => void toggle()}>
              {setup.enabled ? <BellOff /> : <Bell />}
              {t(setup.enabled ? "install.pushDisable" : "install.pushEnable")}
            </Button>
          ) : error === "failed" ? (
            <Button type="button" variant="outline" className="mt-2" onClick={() => { setError(null); setAttempt((n) => n + 1); }}>
              {t("install.pushRetry")}
            </Button>
          ) : !error && (
            <p role="status" className="mt-2 text-xs text-muted-foreground">{t("install.pushLoading")}</p>
          )}
          {setup?.enabled && <p role="status" className="mt-2 text-xs text-text-secondary">{t("install.pushActive")}</p>}
        </>
      )}
    </section>
  );
}
