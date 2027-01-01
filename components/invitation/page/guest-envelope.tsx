"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { themeVars } from "@/components/invitation/page/invitation-page";
import type { InvitationTheme } from "@/lib/data/types";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import type { FlapSide } from "./opening/paper";
import { createOpening, type OpeningPhase } from "./opening/scene";
import "./guest-envelope.css";

const FLAPS: FlapSide[] = ["left", "right", "bottom", "top"];
const MEDIA = "/media/invitations/opening";

/** The guest's first minute with an invitation: a short film, a sealed envelope, and the page behind it (opening/scene.ts) */
export function GuestEnvelope({ title, recipient, hands, print, theme, children }: {
  title: string;
  recipient?: string;
  /** the film starts with the couple's hands (weddings only) */
  hands: boolean;
  print: boolean;
  theme: InvitationTheme;
  children: ReactNode;
}) {
  const { t } = useI18n();
  const [phase, setPhase] = useState<OpeningPhase>(print ? "open" : "film");
  const [readable, setReadable] = useState(print);
  const invitation = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const scene = useRef<ReturnType<typeof createOpening>>(null);
  const firstTheme = useRef(theme);

  useEffect(() => {
    const root = stage.current;
    if (print || !root) return;
    const find = <T extends HTMLElement>(part: string) => root.querySelector<T>(`[data-part="${part}"]`) as T;
    const finish = () => {
      setReadable(true);
      setPhase("open");
    };
    try {
      scene.current = createOpening({
        el: {
          stage: root,
          flowers: find<HTMLCanvasElement>("flowers"),
          film: find<HTMLCanvasElement>("film"),
          flaps: { left: find("left"), right: find("right"), bottom: find("bottom"), top: find("top") },
          seal: find("seal"),
          sealBlank: find("seal-blank"),
        },
        theme: firstTheme.current,
        hands,
        onPhase: (next) => (next === "open" ? finish() : setPhase(next)),
        onReadable: () => setReadable(true),
        onFail: finish,
      });
    } catch {
      queueMicrotask(finish); // no canvas: the invitation matters more than its wrapping
    }
    return () => scene.current?.destroy();
  }, [hands, print]);

  useEffect(() => {
    if (readable) return;
    const root = document.documentElement;
    const before = root.style.overflow;
    root.style.overflow = "hidden";
    window.scrollTo(0, 0);
    return () => void (root.style.overflow = before);
  }, [readable]);

  useEffect(() => {
    if (readable && !print) invitation.current?.focus({ preventScroll: true });
  }, [readable, print]);

  return (
    <div className="min-h-dvh" style={themeVars(theme)}>
      {phase !== "open" && (
        <div ref={stage} className={cn("guest-opening", readable && "pointer-events-none")}>
          <canvas data-part="flowers" className="guest-opening-layer" aria-hidden="true" />
          {FLAPS.map((side) => (
            <div key={side} data-part={side} data-side={side} className="guest-opening-layer guest-opening-flap" aria-hidden="true">
              <canvas className="guest-opening-layer" />
              {side === "top" && (
                <div data-part="seal" className="guest-opening-seal">
                  {/* eslint-disable-next-line @next/next/no-img-element -- already sized and compressed, shared with the canvas */}
                  <img src={`${MEDIA}/seal.webp`} alt="" />
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img data-part="seal-blank" src={`${MEDIA}/seal-blank.webp`} alt="" />
                </div>
              )}
            </div>
          ))}
          <canvas data-part="film" className="guest-opening-layer guest-opening-film" aria-hidden="true" />
          <button
            type="button"
            className="guest-opening-button"
            disabled={phase === "opening"}
            onClick={() => (phase === "film" ? scene.current?.hurry() : scene.current?.open())}
          >
            <span className="guest-opening-words">
              {recipient && <span className="guest-opening-recipient">{t("inv.dear", { name: recipient })}</span>}
              {title && <span className="guest-opening-title">{title}</span>}
              <span className="guest-opening-label">{t("inv.openInvitation")}</span>
            </span>
          </button>
        </div>
      )}
      <div
        ref={invitation}
        tabIndex={-1}
        className={cn(
          "min-h-dvh outline-none print:min-h-0",
          !print && (phase === "opening" || phase === "open" ? "guest-opening-page" : "hidden print:block"),
        )}
      >
        {children}
      </div>
    </div>
  );
}
