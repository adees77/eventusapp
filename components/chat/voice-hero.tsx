"use client";

import { VoiceOrb } from "./voice-orb";
import { Square } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { useSpeech } from "@/lib/voice/use-speech";

/**
 * The voice-first start: one large round mic in the middle. Tap, tell everything
 * in your own words, and the finished phrase is sent as a message.
 * Typing stays available in the chat bar below.
 */
export function VoiceHero({
  title,
  subtitle,
  examples,
  onSend,
  disabled,
  className,
}: {
  title: string;
  subtitle?: string;
  examples?: string[];
  onSend: (text: string) => void;
  disabled?: boolean;
  className?: string;
}) {
  const { t } = useI18n();
  const [live, setLive] = useState("");
  const speech = useSpeech((text, final) => {
    setLive(text);
    if (final && text.trim()) {
      onSend(text.trim());
      setLive("");
    }
  });
  const connecting = speech.state === "connecting";
  const listening = speech.state === "listening" || connecting;

  useEffect(() => {
    if (speech.state === "denied") toast.error(t("voice.denied"));
    if (speech.state === "error") toast.error(t("voice.failed"));
    if (speech.state === "denied" || speech.state === "error") speech.setState("idle");
  }, [speech, t]);

  function toggle() {
    if (!speech.supported) return toast(t("voice.unsupported"));
    if (connecting) return speech.cancel();
    if (listening) return speech.stop();
    setLive("");
    speech.start();
  }

  return (
    <div className={cn("flex flex-col items-center text-center", className)}>
      <h1 className="display max-w-lg text-[30px] md:text-5xl">{title}</h1>
      {subtitle && (
        <p className="mt-2.5 max-w-sm text-[14px] leading-relaxed text-text-secondary md:mt-3 md:max-w-md md:text-md">{subtitle}</p>
      )}

      <div className="relative mt-6 flex size-32 items-center justify-center md:mt-12 md:size-40">
        <button
          type="button"
          onClick={toggle}
          disabled={disabled}
          aria-pressed={listening}
          aria-label={listening ? t("voice.stop") : t("voice.start")}
          className={cn("relative rounded-full transition-transform active:scale-[0.96] disabled:opacity-50", !speech.supported && "opacity-60")}
        >
          <VoiceOrb listening={listening} />
          {listening && (
            <span className="absolute right-0 bottom-0 flex size-7 items-center justify-center rounded-full bg-sun text-sun-foreground shadow">
              <Square className="size-3 fill-current" />
            </span>
          )}
        </button>
      </div>

      <div className="mt-3 min-h-6 max-w-sm px-4 text-[14px] leading-relaxed md:mt-5 md:min-h-12 md:text-[15px]" aria-live="polite">
        {listening ? (
          <span className={live ? "text-foreground" : "text-muted-foreground"}>{live || t(connecting ? "voice.connecting" : "voice.listening")}</span>
        ) : !disabled && (
          <span className="text-muted-foreground">{t("voice.tapToTalk")}</span>
        )}
      </div>
      {examples && examples.length > 0 && !listening && (
        <div className="mt-6 w-full md:mt-8">
          <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 md:mx-0 md:flex-wrap md:justify-center md:px-0">
            {examples.map((ex) => (
              <button
                key={ex}
                type="button"
                disabled={disabled}
                onClick={() => onSend(ex)}
                className="w-[min(72vw,260px)] shrink-0 rounded-2xl bg-card px-4 py-3 text-left text-sm leading-snug text-text-secondary md:w-auto md:max-w-[280px] transition-colors hover:bg-muted hover:text-foreground"
              >
                {ex}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
