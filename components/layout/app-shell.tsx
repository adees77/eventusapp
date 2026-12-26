"use client";

import { useUpdateWatcher } from "./update-watcher";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useSyncExternalStore } from "react";
import { LogoMark } from "@/components/brand/logo";
import { ensureSessionBound, PANEL_ADMIN_ID, syncLiveSession, useAuth } from "@/lib/auth/store";
import { toast } from "sonner";
import { STORAGE_FULL_EVENT, useDataStore } from "@/lib/data/store";
import { useT } from "@/lib/i18n";
import { useSession } from "@/lib/session";
import { BottomNav } from "./bottom-nav";
import { GuestBar } from "./guest-bar";
import { Header } from "./header";
import { HOME_BY_ROLE } from "./nav-items";
import { routes } from "@/lib/routes";
import { isInstalledApp } from "@/lib/pwa";
import { useCaptureInstallPrompt } from "@/components/landing/install-prompt";
import { useCatalogSync } from "@/lib/data/views/catalog";
import { useDealsSync } from "@/lib/data/views/messaging";
import { useIsDemo } from "@/lib/demo/mode";

/** Pages that render without the app chrome */
const BARE = [routes.install, routes.landing, routes.adminLogin, routes.welcome, routes.onboarding, routes.authCallback, routes.forVendors, routes.privacy, routes.terms, routes.blog];
/** Pages open without an account (guest invitation links, the vendors' landing, the feed and vendor profiles) */
const PUBLIC = [routes.landing, routes.feed, routes.welcome, routes.publicInvitationPrefix, routes.authCallback, routes.forVendors, routes.privacy, routes.terms, routes.blog];

/** Guests can preview these sections without opening private detail pages. */
const PUBLIC_EXACT: string[] = [routes.install, routes.assistant, routes.inbox, routes.invitations, routes.me, routes.adminLogin];

const matches = (pathname: string, list: string[]) =>
  list.some((p) => pathname === p || pathname.startsWith(p.endsWith("/") ? p : `${p}/`));

/**
 * Client-only shell: the mock DB lives in localStorage, so we render the app
 * after hydration and show a calm branded splash before that. It also routes
 * by auth state: no account → landing (/) or /welcome, account not onboarded →
 * /onboarding, signed-in user on the landing → their home.
 */
export function AppShell({ children }: { children: React.ReactNode }) {
  // the home-screen app reloads itself when a newer version is live
  useUpdateWatcher();
  useCaptureInstallPrompt();
  const hydrated = useDataStore((s) => s.hydrated);
  // false on the server and during hydration, true afterwards → no SSR mismatch
  const mounted = useSyncExternalStore(
    noopSubscribe,
    () => true,
    () => false,
  );
  const pathname = usePathname();
  const router = useRouter();
  const t = useT();
  const userId = useAuth((s) => s.userId);
  const role = useSession((s) => s.role);
  const bound = useSession((s) => s.bound);
  const user = useDataStore((s) => s.db?.users.find((u) => u.id === userId));

  // a new tab has an empty sessionStorage: wait until it is attached to the account
  const ready = hydrated && mounted && (!userId || bound);
  const isLanding = pathname === "/";
  const appLaunch = pathname === routes.appStart || (isLanding && mounted && isInstalledApp());
  const isPublic = isLanding || matches(pathname, PUBLIC) || PUBLIC_EXACT.includes(pathname);
  const needsOnboarding = !!userId && !!user?.needsOnboarding;
  const target = !ready
    ? null
    : !userId
      ? appLaunch || !isPublic
        ? routes.welcome
        : null
      : needsOnboarding
        ? matches(pathname, [routes.onboarding])
          ? null
          : onboardingStart(pathname)
        : matches(pathname, [routes.onboarding])
          ? // just signed up: a vendor goes on talking to their own assistant (the account's role, as the tab's may lag a moment)
            user?.role === "vendor"
            ? routes.vendorAssistant
            : HOME_BY_ROLE[role]
          : appLaunch || isLanding || pathname === routes.welcome
            ? HOME_BY_ROLE[role]
            : null;

  useEffect(() => {
    if (hydrated && mounted) ensureSessionBound();
  }, [hydrated, mounted, userId]);

  // a real account follows its Supabase session (signed out elsewhere or expired → signed out here)
  useEffect(() => {
    if (hydrated && mounted) return syncLiveSession();
  }, [hydrated, mounted]);

  // live mode reads the marketplace from the server (guests too)
  const demo = useIsDemo();
  // the admin panel reads the whole catalog (hidden things too) through its own server instead
  useCatalogSync(`${hydrated && mounted}|${demo}|${userId ?? ""}`, userId !== PANEL_ADMIN_ID);
  useDealsSync(ready ? userId : null, pathname.startsWith("/messages"), String(demo));

  // the account disappeared (demo reset wipes sign-ups) → back to /welcome
  const orphan = hydrated && !!userId && !user;
  useEffect(() => {
    if (orphan) useAuth.getState().signOut();
  }, [orphan]);

  useEffect(() => {
    if (target) router.replace(target);
  }, [target, router]);

  // the demo DB stopped fitting in localStorage (usually many device photos): say so once
  useEffect(() => {
    let shown = false;
    const onFull = () => {
      if (shown) return;
      shown = true;
      toast.error(t("common.storageFull"), { duration: 10000 });
    };
    window.addEventListener(STORAGE_FULL_EVENT, onFull);
    return () => window.removeEventListener(STORAGE_FULL_EVENT, onFull);
  }, [t]);

  if (!ready || target) return <Splash />;
  if (isLanding || matches(pathname, BARE) || pathname.startsWith(routes.publicInvitationPrefix)) return <>{children}</>;

  if (!userId)
    return (
      <div className="flex min-h-dvh flex-col">
        <GuestBar />
        <main className="flex flex-1 flex-col pb-tabbar lg:pb-0">{children}</main>
        <BottomNav guest />
      </div>
    );

  return (
    <div className="flex min-h-dvh flex-col">
      <Header />
      <main className="flex flex-1 flex-col pb-tabbar lg:pb-0 print:pb-0">{children}</main>
      <BottomNav />
    </div>
  );
}

const noopSubscribe = () => () => {};

/**
 * Where a signed-in user who still needs onboarding goes. «Я исполнитель» on the
 * landing leads to /welcome?as=vendor — that intent must survive this redirect
 * (welcome's own router.replace would otherwise lose the race to this one).
 */
function onboardingStart(pathname: string) {
  const asVendor = pathname === routes.welcome && new URLSearchParams(window.location.search).get("as") === "vendor";
  return asVendor ? routes.onboardingVendor : routes.onboarding;
}

function Splash() {
  const t = useT();
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-6 px-6 text-center" aria-busy="true">
      <LogoMark className="h-8 w-auto opacity-80" />
      {/* CSS-only fallback: shows up only if the app hasn't started (old browser / JS blocked) */}
      <div className="splash-hint flex max-w-xs flex-col items-center gap-3 text-sm text-muted-foreground">
        <p>{t("common.splashHint")}</p>
        <a href="" className="rounded-full px-4 py-1.5 text-foreground bg-foreground/[0.045]">
          {t("common.reload")}
        </a>
      </div>
    </div>
  );
}
