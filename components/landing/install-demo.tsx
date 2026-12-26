"use client";

import { Download, Ellipsis, EllipsisVertical, Share, Smartphone, SquarePlus, ToggleRight } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useEffect, useState } from "react";
import { create } from "zustand";
import Image from "next/image";
import { Button } from "@/components/ui/button";
import { brand } from "@/config/brand";
import { useI18n, type MessageKey } from "@/lib/i18n";
import { appIcon, isInstalledApp } from "@/lib/pwa";
import { cn } from "@/lib/utils";
import { requestInstall, useInstallPrompt } from "./install-prompt";
import { EASE, Float, useReduce, type Side } from "./story-kit";

type Platform = "ios" | "android";
const usePlatform = create<{ platform: Platform | null }>(() => ({ platform: null }));
const STEPS = {
  ios: [
    { label: "install.iosMenu", icon: Ellipsis },
    { label: "install.iosShare", icon: Share },
    { label: "install.iosHome", icon: SquarePlus },
    { label: "install.iosWebApp", icon: ToggleRight },
    { label: "install.iosAdd", icon: Download },
    { label: "install.open", icon: Smartphone },
  ],
  android: [
    { label: "install.androidMenu", icon: EllipsisVertical },
    { label: "install.androidShortcut", icon: SquarePlus },
    { label: "install.androidInstall", icon: Download },
    { label: "install.open", icon: Smartphone },
  ],
} as const satisfies Record<Platform, readonly { label: MessageKey; icon: typeof Smartphone }[]>;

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
  const dur = (seconds: number) => reduce ? 0 : seconds;
  const steps = STEPS[platform];
  const [index, setIndex] = useState(0);
  useEffect(() => {
    if (reduce) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") setIndex((step) => (step + 1) % steps.length);
    }, 2300);
    return () => window.clearInterval(timer);
  }, [reduce, steps.length]);
  const i = reduce ? steps.length - 1 : index;
  const { icon: Icon, label } = steps[i];

  return (
    <div className={cn(
      "relative flex flex-1 flex-col items-center justify-center overflow-hidden bg-ink px-6 text-center text-white",
      embedded ? "rounded-2xl py-4" : "-mx-4 -mt-[52px] -mb-4",
    )}>
      <span className="text-xs font-medium text-white/65">{platform === "ios" ? "Safari · iPhone" : "Chrome · Android"}</span>
      <AnimatePresence mode="wait" initial={false}>
        <motion.div key={label} initial={{ opacity: 0, y: dur(8) }} animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0 }} transition={{ duration: dur(0.22), ease: EASE }}
          className={cn(
            "flex min-h-36 w-full flex-col items-center justify-center gap-4 rounded-[28px] bg-white/10 px-4 py-5",
            embedded ? "my-4" : "my-7",
          )}
        >
          {i === steps.length - 1 ? <AppIcon size={68} /> : <Icon className="size-9 text-sun" strokeWidth={1.7} />}
          <span className="font-medium leading-snug">{t(label)}</span>
        </motion.div>
      </AnimatePresence>
      <div className="flex gap-1.5" aria-hidden>
        {steps.map(({ label }, step) => <span className={cn("h-1 w-4 rounded-full", step === i ? "bg-sun" : "bg-white/20")} key={label} />)}
      </div>
    </div>
  );
}

export function InstallControls({ dark = false, detailed = false }: { dark?: boolean; detailed?: boolean }) {
  const { t } = useI18n();
  const platform = useCurrentPlatform();
  const prompt = useInstallPrompt((s) => s.event);
  const installed = useInstallPrompt((s) => s.installed);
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
      {prompt && platform === "android" && !isInstalledApp() && (
        <Button variant="sun" className="h-11 w-fit px-5" onClick={() => void requestInstall()}><Download />{t("landing.installNow")}</Button>
      )}
      {installed && <p className="text-sm" role="status">{t("install.installed")}</p>}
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
