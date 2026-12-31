"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type CSSProperties, type ReactNode } from "react";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { WeddingOpening } from "./wedding-opening";
import "./guest-envelope.css";

const reducedMotionQuery = "(prefers-reduced-motion: reduce)";
function watchReducedMotion(notify: () => void) {
  const media = window.matchMedia(reducedMotionQuery);
  media.addEventListener("change", notify);
  return () => media.removeEventListener("change", notify);
}

export function GuestEnvelope({ title, recipient, wedding, print, style, children }: {
  title: string;
  recipient?: string;
  wedding: boolean;
  print: boolean;
  style: CSSProperties;
  children: ReactNode;
}) {
  const { t } = useI18n();
  const [stage, setStage] = useState<"closed" | "opening" | "open">("closed");
  const [warmReveal, setWarmReveal] = useState(false);
  const invitation = useRef<HTMLDivElement>(null);
  const reduceMotion = useSyncExternalStore(watchReducedMotion, () => window.matchMedia(reducedMotionQuery).matches, () => false);
  const showInvitation = stage === "open" || (wedding && reduceMotion);
  const finishFilm = useCallback((completed: boolean) => {
    setWarmReveal(completed);
    setStage("open");
  }, []);

  useEffect(() => {
    if (stage === "open" && !print) invitation.current?.focus();
  }, [stage, print]);

  return (
    <div className="min-h-dvh" style={style}>
      {!print && !showInvitation && wedding && <WeddingOpening onFinish={finishFilm} />}
      {!print && !showInvitation && !wedding && (
        <section className={cn("guest-invite-intro", stage === "opening" && "guest-invite-opening")}
          onAnimationEnd={(event) => {
            if (event.target === event.currentTarget && stage === "opening") setStage("open");
          }}>
          <div className="relative mx-auto grid w-full max-w-[32rem] justify-items-center gap-4 text-center sm:gap-6">
            {recipient && <p className="text-sm text-[var(--inv-muted)]">{t("inv.dear", { name: recipient })}</p>}
            {title && (
              <h1 className="max-w-full text-[clamp(2rem,7vw,4rem)] leading-[1.08] [overflow-wrap:anywhere] [text-wrap:balance]"
                style={{ fontFamily: "var(--inv-display)" }}>
                {title}
              </h1>
            )}
            <button type="button" className="guest-invite-button" disabled={stage === "opening"} onClick={() => setStage("opening")}>
              <span className="guest-invite-envelope" aria-hidden="true">
                <span className="guest-invite-letter"><span /><span /></span>
                <span className="guest-invite-pocket" />
                <span className="guest-invite-flap" />
                <span className="guest-invite-seal" />
              </span>
              <span className="guest-invite-label">{t("inv.openInvitation")}</span>
            </button>
          </div>
        </section>
      )}
      <div ref={invitation} tabIndex={-1} className={cn(
        "min-h-dvh outline-none print:min-h-0",
        !print && !showInvitation && "hidden print:block",
        !print && stage === "open" && (warmReveal ? "guest-invite-warm-reveal" : "guest-invite-reveal"),
      )}>
        {children}
      </div>
    </div>
  );
}
