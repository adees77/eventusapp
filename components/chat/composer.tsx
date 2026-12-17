"use client";

import { VoiceOrb } from "./voice-orb";
import { ArrowUp, Square } from "lucide-react";
import { useEffect, useRef } from "react";
import { toast } from "sonner";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { VOICE_LANGS, useSpeech } from "@/lib/voice/use-speech";

export function Composer({
  value,
  onChange,
  onSubmit,
  onStop,
  busy,
  placeholder,
  autoFocus,
}: {
  value: string;
  onChange: (v: string) => void;
  onSubmit: (v: string) => void;
  onStop: () => void;
  busy: boolean;
  placeholder: string;
  autoFocus?: boolean;
}) {
  const { t } = useI18n();
  const ref = useRef<HTMLTextAreaElement>(null);
  const baseRef = useRef("");

  const speech = useSpeech((text, final) => {
    const base = baseRef.current ? `${baseRef.current} ` : "";
    onChange(base + text);
    if (final) baseRef.current = base + text;
  });

  // auto-grow
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 200)}px`;
  }, [value]);

  useEffect(() => {
    if (speech.state === "denied") toast.error(t("voice.denied"));
    if (speech.state === "error") toast.error(t("voice.failed"));
    if (speech.state === "denied" || speech.state === "error") speech.setState("idle");
  }, [speech, t]);

  function submit() {
    if (!value.trim() || busy) return;
    speech.cancel();
    onSubmit(value);
    baseRef.current = "";
  }

  function toggleMic() {
    if (!speech.supported) return toast(t("voice.unsupported"));
    if (speech.state === "listening") return speech.stop();
    if (speech.state === "connecting") return speech.cancel();
    baseRef.current = value.trim();
    speech.start();
  }

  const connecting = speech.state === "connecting";
  const listening = speech.state === "listening" || connecting;
  const status = connecting ? t("voice.connecting") : t("voice.listening");
  const langShort = speech.lang.slice(0, 2).toUpperCase();

  const micButton = (cls?: string) => (
    <button
      type="button"
      onClick={toggleMic}
      aria-pressed={listening}
      aria-label={listening ? t("voice.stop") : t("voice.start")}
      className={cn(
        "relative flex size-10 shrink-0 items-center justify-center rounded-full transition-transform active:scale-[0.95]",
        !speech.supported && "opacity-50",
        cls,
      )}
    >
      <VoiceOrb listening={listening} size="sm" />
      {listening && (
        <span className="absolute -right-0.5 -bottom-0.5 flex size-4 items-center justify-center rounded-full bg-sun text-sun-foreground">
          <Square className="size-2 fill-current" />
        </span>
      )}
    </button>
  );
  const sendButton = busy ? (
    <button
      type="button"
      onClick={onStop}
      aria-label={t("chat.stop")}
      className="flex size-10 shrink-0 items-center justify-center rounded-full bg-foreground text-background transition-colors active:scale-[0.97]"
    >
      <Square className="size-3.5 fill-current" />
    </button>
  ) : (
    <button
      type="button"
      onClick={submit}
      disabled={!value.trim()}
      aria-label={t("chat.send")}
      className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground transition-[background-color,opacity] hover:bg-primary-hover active:scale-[0.97] disabled:opacity-30"
    >
      <ArrowUp className="size-[18px]" strokeWidth={2} />
    </button>
  );

  return (
    <div
      className={cn(
        // phone: one slim row (mic · text · send); desktop: a box with controls under the text
        "flex items-end gap-1 rounded-[26px] border bg-card p-1.5 shadow-soft transition-colors md:block md:rounded-2xl md:p-2 md:shadow-lift",
        listening ? "border-primary/50" : "border-border focus-within:border-primary/40",
      )}
    >
      {micButton("md:hidden")}
      <textarea
        ref={ref}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
            e.preventDefault();
            submit();
          }
        }}
        rows={1}
        maxLength={4000}
        autoFocus={autoFocus}
        placeholder={listening ? status : placeholder}
        aria-label={placeholder}
        className="block max-h-[200px] min-h-10 min-w-0 flex-1 resize-none bg-transparent px-2 py-2 text-[16px] leading-6 outline-none placeholder:truncate placeholder:text-muted-foreground md:min-h-12 md:w-full md:px-3 md:pt-2.5 md:pb-0 md:text-md md:leading-relaxed"
      />
      <div className="md:hidden">{sendButton}</div>
      <div className="hidden items-center justify-between gap-2 px-1 pt-1 md:flex">
        <div className="flex items-center gap-1 text-xs text-muted-foreground">
          {listening && (
            <span className="flex items-center gap-2 pl-2 text-primary" aria-live="polite">
              <span className="flex h-3 items-end gap-[2px]" aria-hidden>
                <span className="w-[3px] animate-[voice_900ms_ease-in-out_infinite] rounded-full bg-primary" />
                <span className="w-[3px] animate-[voice_900ms_ease-in-out_150ms_infinite] rounded-full bg-primary" />
                <span className="w-[3px] animate-[voice_900ms_ease-in-out_300ms_infinite] rounded-full bg-primary" />
              </span>
              {status}
            </span>
          )}
        </div>
        <div className="flex items-center gap-1.5">
          <Tooltip>
            <TooltipTrigger
              render={
                <button
                  type="button"
                  onClick={() => {
                    const i = VOICE_LANGS.indexOf(speech.lang);
                    speech.setLang(VOICE_LANGS[(i + 1) % VOICE_LANGS.length]);
                  }}
                  disabled={listening}
                  className="h-9 rounded-lg px-2 text-xs font-medium text-muted-foreground tabular-nums transition-colors hover:bg-muted hover:text-foreground disabled:opacity-50"
                  aria-label={t("voice.language")}
                />
              }
            >
              {langShort}
            </TooltipTrigger>
            <TooltipContent>
              {t("voice.language")}: {t(`voice.langs.${speech.lang}`)}
            </TooltipContent>
          </Tooltip>
          {micButton()}
          {sendButton}
        </div>
      </div>
    </div>
  );
}
