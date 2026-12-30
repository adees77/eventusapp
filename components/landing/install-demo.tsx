"use client";

import { Bell, BookOpen, ChevronLeft, ChevronRight, Copy, Download, Ellipsis, EllipsisVertical, History, Pause, Play, Plus, RefreshCw, Share, Smartphone, SquarePlus, ToggleRight } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useEffect, useState, type ReactNode } from "react";
import { create } from "zustand";
import Image from "next/image";
import { Button } from "@/components/ui/button";
import { reloadApp, useUpdateAvailable } from "@/components/layout/update-watcher";
import { brand } from "@/config/brand";
import { useI18n, type MessageKey } from "@/lib/i18n";
import { appIcon } from "@/lib/pwa";
import { cn } from "@/lib/utils";
import { requestInstall, useInstallDetected, useInstallPrompt } from "./install-prompt";
import { EASE, Float, useReduce, type Side } from "./story-kit";

type Platform = "ios" | "android";
type Frame = "browser" | "ios-menu" | "share" | "share-expanded" | "ios-confirm" | "android-menu" | "android-choice" | "android-confirm" | "home" | "push-setup" | "push-permission";
type InstallStep = { label: MessageKey; icon: typeof Smartphone; frame: Frame };

const usePlatform = create<{ platform: Platform | null }>(() => ({ platform: null }));
const STEPS = {
  ios: [
    { label: "install.iosMenu", icon: Ellipsis, frame: "browser" },
    { label: "install.iosShare", icon: Share, frame: "ios-menu" },
    { label: "install.iosShareMore", icon: Ellipsis, frame: "share" },
    { label: "install.iosHome", icon: SquarePlus, frame: "share-expanded" },
    { label: "install.iosWebApp", icon: ToggleRight, frame: "ios-confirm" },
    { label: "install.iosAdd", icon: Download, frame: "ios-confirm" },
    { label: "install.open", icon: Smartphone, frame: "home" },
    { label: "install.pushEnable", icon: Bell, frame: "push-setup" },
    { label: "install.pushAllow", icon: Bell, frame: "push-permission" },
  ],
  android: [
    { label: "install.androidMenu", icon: EllipsisVertical, frame: "browser" },
    { label: "install.androidShortcut", icon: SquarePlus, frame: "android-menu" },
    { label: "install.androidChoose", icon: Download, frame: "android-choice" },
    { label: "install.androidInstall", icon: Download, frame: "android-confirm" },
    { label: "install.open", icon: Smartphone, frame: "home" },
    { label: "install.pushEnable", icon: Bell, frame: "push-setup" },
    { label: "install.pushAllow", icon: Bell, frame: "push-permission" },
  ],
} as const satisfies Record<Platform, readonly InstallStep[]>;

function useCurrentPlatform(): Platform {
  return usePlatform((s) => s.platform) ?? (typeof navigator !== "undefined" && /android/i.test(navigator.userAgent) ? "android" : "ios");
}

function AppIcon({ size }: { size: number }) {
  return <Image src={appIcon("icon-192.png")} alt="" width={size} height={size} unoptimized className="rounded-[22%] shadow-lift" />;
}

export function InstallScreen({ embedded = false }: { embedded?: boolean }) {
  const platform = useCurrentPlatform();
  return <InstallLoop key={platform} platform={platform} embedded={embedded} />;
}

function InstallLoop({ platform, embedded }: { platform: Platform; embedded: boolean }) {
  const { t } = useI18n();
  const storyReducedMotion = useReduce();
  const systemReducedMotion = useReducedMotion();
  const reduce = storyReducedMotion || !!systemReducedMotion;
  const steps = STEPS[platform];
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [manual, setManual] = useState(false);
  const stepIndex = reduce && !embedded ? steps.length - 1 : index;
  const step = steps[stepIndex];
  const auto = playing && (!reduce || manual);

  useEffect(() => {
    if (!auto) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") setIndex((i) => (i + 1) % steps.length);
    }, 2800);
    return () => window.clearInterval(timer);
  }, [auto, steps.length]);

  function move(delta: number) {
    setPlaying(false);
    setIndex((i) => (i + delta + steps.length) % steps.length);
  }

  return (
    <div className={cn(
      "flex min-w-0 flex-1 flex-col",
      embedded ? "mx-auto w-full max-w-[260px] gap-1.5" : "-mx-4 -mt-[52px] -mb-4",
    )}>
      <div className={cn(
        "relative isolate flex min-h-0 flex-1 flex-col overflow-hidden bg-ink",
        embedded && "rounded-[30px] border-[5px] border-ink shadow-soft",
      )}>
        <div className={cn("light-preview relative min-h-0 flex-1 overflow-hidden bg-background text-foreground", embedded && "h-[256px] flex-none")}>
          <AnimatePresence mode="wait" initial={false}>
            <motion.div key={step.frame} className="absolute inset-0"
              initial={{ opacity: 0, y: reduce ? 0 : 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
              transition={{ duration: reduce ? 0 : 0.19, ease: EASE }}
            >
              <PhonePreview platform={platform} step={step} reduce={reduce} />
            </motion.div>
          </AnimatePresence>
        </div>
        <p className="flex min-h-12 items-center gap-2 bg-ink px-3 py-1.5 text-left text-[11px] leading-tight text-white">
          <span className="shrink-0 rounded-full bg-sun px-1.5 py-0.5 font-semibold tabular-nums text-ink">{stepIndex + 1}/{steps.length}</span>
          <span>{t(step.label)}</span>
        </p>
      </div>
      {embedded && (
        <div className="flex items-center justify-center gap-1">
          <Button type="button" variant="ghost" size="icon-sm" aria-label={t("install.prevStep")} onClick={() => move(-1)}><ChevronLeft /></Button>
          <Button type="button" variant="ghost" size="icon-sm" aria-label={t(auto ? "install.pause" : "install.play")}
            onClick={() => { setManual(true); setPlaying(!auto); }}>
            {auto ? <Pause /> : <Play />}
          </Button>
          <Button type="button" variant="ghost" size="icon-sm" aria-label={t("install.nextStep")} onClick={() => move(1)}><ChevronRight /></Button>
        </div>
      )}
    </div>
  );
}

function TapTarget({ children, className, reduce }: { children: ReactNode; className?: string; reduce: boolean }) {
  return (
    <span data-install-target className={cn("relative isolate inline-flex items-center gap-2 rounded-xl bg-sun/30 px-2.5 py-1.5 font-semibold text-ink ring-2 ring-sun", className)}>
      {children}
      {!reduce && (
        <motion.span aria-hidden className="pointer-events-none absolute inset-0 rounded-[inherit] ring-2 ring-sun"
          initial={{ opacity: 0.75, scale: 1 }} animate={{ opacity: 0, scale: 1.12 }}
          transition={{ duration: 0.95, ease: EASE, repeat: 1, repeatDelay: 0.25 }} />
      )}
    </span>
  );
}

function EventusPreview({ compact = false }: { compact?: boolean }) {
  const { t } = useI18n();
  return (
    <div className={cn("flex min-h-0 flex-1 flex-col items-center justify-center gap-2.5 px-4 text-center text-white", compact ? "surface-ink" : "bg-primary/90")}>
      <AppIcon size={34} />
      <span className="display max-w-[180px] text-base leading-tight">{t("landing.installPageTitle")}</span>
      <span className="rounded-full bg-sun px-3 py-1 text-[10px] font-medium text-ink">{t("landing.start")}</span>
    </div>
  );
}

function SiteIdentity() {
  return (
    <div className="flex items-center gap-2.5">
      <AppIcon size={34} />
      <div className="min-w-0">
        <div className="truncate text-xs font-semibold">{brand.name}</div>
        <div className="truncate text-[10px] text-text-secondary">eventusai.app</div>
      </div>
    </div>
  );
}

function PhonePreview({ platform, step, reduce }: { platform: Platform; step: InstallStep; reduce: boolean }) {
  const { t } = useI18n();
  if (step.frame === "push-setup" || step.frame === "push-permission") {
    return (
      <div className="relative flex h-full flex-col justify-center bg-background px-3">
        <div className="rounded-2xl bg-card p-3 shadow-soft">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <SiteIdentity />
            {step.frame === "push-setup" && (
              <TapTarget reduce={reduce} className="text-[10px]">
                <Bell className="size-3 shrink-0" />{t("install.pushEnable")}
              </TapTarget>
            )}
          </div>
          <p className="mt-3 text-xs font-medium">{t("install.pushTitle")}</p>
          <p className="mt-1 text-[10px] leading-relaxed text-text-secondary">{t("install.pushAbout")}</p>
        </div>
        {step.frame === "push-permission" && (
          <div className="absolute inset-0 grid place-items-center bg-ink/30 p-3">
            <div className="w-full rounded-2xl bg-card p-3 text-center shadow-lift">
              <Bell className="mx-auto mb-2 size-5 text-primary" />
              <p className="text-xs font-semibold">{t("install.pushRequest")}</p>
              <TapTarget reduce={reduce} className="mt-3 text-[11px]">{t("install.pushAllow")}</TapTarget>
            </div>
          </div>
        )}
      </div>
    );
  }

  if (step.frame === "home") {
    return (
      <div className="surface-ink flex h-full flex-col items-center justify-center px-5">
        <div className="grid w-full max-w-[200px] grid-cols-3 place-items-center gap-4">
          {Array.from({ length: 8 }, (_, n) => <span key={n} aria-hidden className="size-9 rounded-[10px] bg-white/15" />)}
          <TapTarget reduce={reduce} className="flex-col bg-white/15 px-1.5 py-1.5 text-white">
            <AppIcon size={37} />
            <span className="text-[9px] leading-none">Eventus</span>
          </TapTarget>
        </div>
      </div>
    );
  }

  if (step.frame === "ios-confirm") {
    const adding = step.label === "install.iosAdd";
    const animateSwitch = !adding && !reduce;
    const webAppSwitch = (
      <span aria-hidden className="relative flex h-5 w-9 shrink-0 items-center rounded-full bg-green-600 p-0.5">
        <motion.span className="size-4 rounded-full bg-white shadow-sm"
          initial={animateSwitch ? { x: 0 } : false} animate={{ x: 16 }}
          transition={{ duration: animateSwitch ? 0.22 : 0, delay: animateSwitch ? 0.55 : 0 }} />
      </span>
    );
    return (
      <div className="flex h-full flex-col justify-center bg-background px-3 text-ink">
        <div className="rounded-2xl bg-card p-3 shadow-soft">
          <div className="mb-3 flex items-center justify-between gap-2">
            <span className="text-[11px] font-medium">{t("landing.iosAddHome")}</span>
            {adding
              ? <TapTarget reduce={reduce} className="shrink-0 text-[11px]">{t("landing.iosAdd")}</TapTarget>
              : <span className="text-[11px] font-medium text-primary">{t("landing.iosAdd")}</span>}
          </div>
          <div className="rounded-xl bg-muted/60 p-2.5"><SiteIdentity /></div>
          <div className="mt-3 flex items-center justify-between gap-2 rounded-xl bg-muted/60 px-2.5 py-2">
            <span className="text-[11px] leading-tight">{t("install.iosWebAppLabel")}</span>
            {adding ? webAppSwitch : <TapTarget reduce={reduce} className="shrink-0 p-0.5">{webAppSwitch}</TapTarget>}
          </div>
        </div>
      </div>
    );
  }

  const ios = platform === "ios";
  const MenuIcon = ios ? Ellipsis : EllipsisVertical;
  return (
    <div className={cn("relative flex h-full flex-col bg-background", ios && "flex-col-reverse")}>
      <div className="z-10 flex shrink-0 items-center gap-2 bg-background px-3 py-2 text-ink">
        <span className="min-w-0 flex-1 truncate rounded-full bg-muted px-3 py-1.5 text-center text-[10px]">eventusai.app</span>
        {step.frame === "browser"
          ? <TapTarget reduce={reduce} className="p-1.5"><MenuIcon className="size-4" /></TapTarget>
          : <MenuIcon className="size-4 shrink-0" />}
      </div>
      <EventusPreview compact={ios} />
      {step.frame === "ios-menu" && (
        <div className="absolute right-2 bottom-12 z-20 grid min-w-36 gap-2 rounded-2xl bg-card p-2.5 text-left text-[11px] shadow-lift">
          <TapTarget reduce={reduce}><Share className="size-3.5" />{t("install.iosShareLabel")}</TapTarget>
          <span className="flex items-center gap-2 px-2.5 py-1"><BookOpen className="size-3.5" />{t("landing.iosReading")}</span>
        </div>
      )}
      {(step.frame === "share" || step.frame === "share-expanded") && (
        <motion.div className="absolute inset-x-0 bottom-0 z-20 rounded-t-2xl bg-card p-3 text-ink shadow-lift"
          initial={reduce ? false : { y: 36 }} animate={{ y: 0 }} transition={{ duration: 0.24, ease: EASE }}>
          <div aria-hidden className="mx-auto mb-3 h-1 w-8 rounded-full bg-foreground/20" />
          <SiteIdentity />
          {step.frame === "share" && (
            <div aria-hidden className="mt-3 grid grid-cols-4 place-items-center border-y border-foreground/10 py-2">
              {["bg-sky-500/25", "bg-emerald-500/25", "bg-amber-500/25", "bg-indigo-500/25"].map((color) => (
                <span key={color} className={cn("size-7 rounded-lg", color)} />
              ))}
            </div>
          )}
          <div className="mt-3 flex flex-col gap-2 text-[11px]">
            <span className="flex items-center gap-2 rounded-xl bg-muted/65 px-2.5 py-1.5"><Copy className="size-3.5" />{t("landing.iosCopy")}</span>
            {step.frame === "share" ? (
              <TapTarget reduce={reduce}><Ellipsis className="size-3.5 shrink-0" />{t("install.iosShareMoreLabel")}</TapTarget>
            ) : (
              <>
                <span className="flex items-center gap-2 rounded-xl bg-muted/65 px-2.5 py-1.5"><BookOpen className="size-3.5" />{t("landing.iosReading")}</span>
                <TapTarget reduce={reduce}><SquarePlus className="size-3.5 shrink-0" />{t("landing.iosAddHome")}</TapTarget>
              </>
            )}
          </div>
        </motion.div>
      )}
      {step.frame === "android-menu" && (
        <div className="absolute top-2 right-2 left-6 z-20 grid gap-2 rounded-xl bg-card p-2.5 text-left text-[11px] shadow-lift">
          <span className="flex items-center gap-2 px-2.5 py-1"><Plus className="size-3.5" />{t("landing.andNewTab")}</span>
          <span className="flex items-center gap-2 px-2.5 py-1"><History className="size-3.5" />{t("landing.andHistory")}</span>
          <TapTarget reduce={reduce}><Smartphone className="size-3.5 shrink-0" />{t("install.androidMenuLabel")}</TapTarget>
        </div>
      )}
      {(step.frame === "android-choice" || step.frame === "android-confirm") && (
        <div className="absolute inset-0 z-20 flex items-center justify-center bg-ink/45 px-3">
          <div className="w-full max-w-52 rounded-2xl bg-card p-3 text-left text-[11px] shadow-lift">
            {step.frame === "android-choice" ? (
              <div className="grid gap-2">
                <TapTarget reduce={reduce}><Download className="size-3.5" />{t("landing.andInstall")}</TapTarget>
                <span className="flex items-center gap-2 px-2.5 py-1.5"><SquarePlus className="size-3.5" />{t("install.androidCreateShortcut")}</span>
              </div>
            ) : (
              <>
                <p className="mb-3 font-semibold">{t("landing.andInstallTitle")}</p>
                <SiteIdentity />
                <div className="mt-3 flex items-center justify-end gap-2.5">
                  <span className="text-text-secondary">{t("landing.iosCancel")}</span>
                  <TapTarget reduce={reduce}>{t("landing.andInstall")}</TapTarget>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export function InstallControls({ dark = false, detailed = false }: { dark?: boolean; detailed?: boolean }) {
  const { t } = useI18n();
  const updateAvailable = useUpdateAvailable();
  const platform = useCurrentPlatform();
  const prompt = useInstallPrompt((s) => s.event);
  const installed = useInstallDetected();
  const updateButton = updateAvailable ? (
    <Button variant="sun" className="h-11 w-fit px-5" onClick={reloadApp}><RefreshCw />{t("install.update")}</Button>
  ) : null;
  if (installed) return updateButton;
  return (
    <div className="flex flex-col gap-3">
      <div className={cn("flex w-fit gap-0.5 rounded-full p-1 text-sm", dark ? "bg-white/10" : "bg-foreground/[0.06]")}>
        {(["ios", "android"] as const).map((p) => (
          <button key={p} type="button" aria-pressed={platform === p} onClick={() => usePlatform.setState({ platform: p })}
            className={cn("h-9 rounded-full px-4 transition-colors", platform === p ? "bg-ink text-white" : "opacity-70 hover:opacity-100")}
          >
            {t(p === "ios" ? "landing.installIos" : "landing.installAndroid")}
          </button>
        ))}
      </div>
      <p className={cn("max-w-md text-xs leading-relaxed", dark ? "text-white/70" : "text-text-secondary")}>
        {t(platform === "ios" ? "install.iosGuide" : "install.androidGuide")}
      </p>
      {detailed && (
        <ol className="flex flex-col gap-2">
          {STEPS[platform].map(({ label, icon: Icon }) => (
            <li key={label} className="flex gap-3 rounded-xl bg-muted/60 px-3 py-2.5 text-sm">
              <Icon className="size-4 shrink-0 text-primary" /> {t(label)}
            </li>
          ))}
        </ol>
      )}
      {updateButton ?? (prompt && platform === "android" && (
        <Button variant="sun" className="h-11 w-fit px-5" onClick={() => void requestInstall()}><Download />{t("landing.installNow")}</Button>
      ))}
    </div>
  );
}

export function InstallFloat({ side }: { side: Side }) {
  const { t } = useI18n();
  return (
    <Float side={side} top="10%" out={-200} delay={0.6} className="bg-sun text-sun-foreground">
      <Smartphone className="size-4" />
      {t("landing.installNoStore")}
    </Float>
  );
}

export function InstallBrand() {
  return <div className="flex items-center gap-3"><AppIcon size={56} /><span className="text-lg font-medium">{brand.name}</span></div>;
}
