"use client";

import { useEffect, useRef } from "react";
import { useI18n } from "@/lib/i18n";

const PLAYBACK_TIMEOUT_MS = 4500;
const FINISH_COLOR = [248, 238, 219]; // Matches the final beige frame in the film.
const START_COLOR = [12, 22, 39];

export function WeddingOpening({ onFinish }: { onFinish: (completed: boolean) => void }) {
  const { t } = useI18n();
  const video = useRef<HTMLVideoElement>(null);
  const scene = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const player = video.current;
    if (!player) return;
    let active = true;
    let lastTime = 0;
    let timer: ReturnType<typeof setTimeout>;

    function restartTimeout() {
      clearTimeout(timer);
      timer = setTimeout(() => onFinish(false), PLAYBACK_TIMEOUT_MS);
    }
    const onProgress = () => {
      const time = player.currentTime;
      if (time !== lastTime) restartTimeout();
      lastTime = time;
      // Keep the surround in step with the film on screens wider or taller than 9:16.
      const light = Math.max(0, Math.min(1, (time - 6.65) / 1.24));
      const color = START_COLOR.map((value, i) => Math.round(value + (FINISH_COLOR[i] - value) * light));
      scene.current?.style.setProperty("--guest-invite-film-bg", `rgb(${color.join(" ")})`);
    };

    player.addEventListener("timeupdate", onProgress);
    restartTimeout();
    void player.play().catch(() => { if (active) onFinish(false); });
    return () => {
      active = false;
      clearTimeout(timer);
      player.removeEventListener("timeupdate", onProgress);
    };
  }, [onFinish]);

  return (
    <div ref={scene} className="guest-invite-film">
      <video ref={video} src="/media/invitations/wedding-opening.mp4" width={720} height={1280}
        muted playsInline autoPlay aria-hidden="true"
        onEnded={() => onFinish(true)} onError={() => onFinish(false)} />
      <button type="button" className="guest-invite-film-skip" onClick={() => onFinish(false)}>
        {t("inv.skipOpening")}
      </button>
    </div>
  );
}
