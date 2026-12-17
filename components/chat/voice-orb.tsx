"use client";

import { LogoMark } from "@/components/brand/logo";
import { cn } from "@/lib/utils";

/**
 * The voice button as a living EVENTUS orb: a slow halo turns around it and a light runs across it all
 * the time (it invites a tap); while listening it breathes and sends out rings. `size`: hero or inline.
 */
export function VoiceOrb({ listening, size = "lg" }: { listening: boolean; size?: "lg" | "sm" }) {
  const lg = size === "lg";
  return (
    <span className={cn("relative flex items-center justify-center", lg ? "size-20 md:size-24" : "size-10")} aria-hidden>
      {/* turning halo */}
      <span
        className={cn(
          "absolute rounded-full opacity-70 blur-[6px] motion-safe:animate-[orb-spin_6s_linear_infinite]",
          lg ? "-inset-2" : "-inset-0.5 blur-[3px]",
          listening && "opacity-100 motion-safe:animate-[orb-spin_2.4s_linear_infinite]",
        )}
        style={{ background: "conic-gradient(from 0deg, var(--primary), var(--sun), color-mix(in srgb, var(--primary) 40%, white), var(--primary))" }}
      />
      {listening && lg && (
        <>
          <span className="absolute inset-0 rounded-full bg-primary/25 motion-safe:animate-[mic-ring_1.8s_ease-out_infinite]" />
          <span className="absolute inset-0 rounded-full bg-primary/15 motion-safe:animate-[mic-ring_1.8s_ease-out_0.6s_infinite]" />
        </>
      )}
      {/* the orb */}
      <span
        className={cn(
          "surface-ink relative flex size-full items-center justify-center overflow-hidden rounded-full motion-safe:animate-[orb-breathe_3.2s_ease-in-out_infinite]",
          listening && "motion-safe:animate-[orb-breathe_1.1s_ease-in-out_infinite]",
        )}
      >
        {/* a light running across */}
        <span className="absolute inset-0 bg-[linear-gradient(110deg,transparent_30%,rgb(255_255_255/0.28)_50%,transparent_70%)] bg-[length:250%_100%] motion-safe:animate-[orb-shimmer_2.8s_ease-in-out_infinite]" />
        <LogoMark title="" className={cn("relative h-auto text-white", lg ? "w-[70%]" : "w-[74%]")} />
      </span>
    </span>
  );
}
