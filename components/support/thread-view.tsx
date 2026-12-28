"use client";

import { ArrowUp } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { LogoMark } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";
import { INTL_LOCALE, useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";

export interface ThreadItem {
  id: string;
  text: string;
  createdAt: string;
  /** on the right, in the reader's colour */
  mine: boolean;
  /** a small line above the bubble (who wrote it) */
  author?: string;
  /** an EVENTUS mark next to it (support's or the platform's own messages) */
  brand?: boolean;
  system?: boolean;
  photos?: React.ReactNode;
  replyLabel?: string;
  onReply?: () => void;
}

/**
 * A plain chat: bubbles by day and a field to write. Used by the support chat on both sides and by
 * the panel's read-only view of a client↔vendor chat (`onSend` omitted).
 */
export function ThreadView({
  items,
  onSend,
  pending,
  placeholder,
  empty,
  className,
  aboveInput,
}: {
  items: ThreadItem[];
  onSend?: (text: string) => Promise<void> | void;
  pending?: boolean;
  placeholder?: string;
  empty?: React.ReactNode;
  className?: string;
  aboveInput?: React.ReactNode;
}) {
  const { t, date, locale } = useI18n();
  const time = new Intl.DateTimeFormat(INTL_LOCALE[locale], { hour: "2-digit", minute: "2-digit" });
  const [text, setText] = useState("");
  const end = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    end.current?.scrollIntoView({ block: "end" });
  }, [items.length]);
  useEffect(() => {
    const el = field.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
  }, [text]);

  const send = async () => {
    const v = text.trim();
    if (!v || pending || !onSend) return;
    setText("");
    await onSend(v);
  };

  return (
    <div className={cn("flex min-h-0 flex-1 flex-col", className)}>
      <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto py-4">
        {items.length === 0 && empty}
        {items.map((m, i) => {
          const day = m.createdAt.slice(0, 10);
          const showDay = i === 0 || items[i - 1].createdAt.slice(0, 10) !== day;
          return (
            <div key={m.id} className="flex flex-col gap-2">
              {showDay && <div className="my-2 self-center rounded-full bg-foreground/[0.05] px-3 py-1 text-xs text-muted-foreground">{date(day, "d MMMM")}</div>}
              {m.system ? (
                <p className="self-center px-6 text-center text-xs text-muted-foreground">{m.text}</p>
              ) : (
                <div className={cn("flex max-w-[85%] items-end gap-2", m.mine ? "self-end" : "self-start")}>
                  {m.brand && !m.mine && (
                    <span className="mb-1 flex size-7 shrink-0 items-center justify-center rounded-full bg-card">
                      <LogoMark className="h-2.5 w-auto" />
                    </span>
                  )}
                  <div
                    className={cn(
                      "rounded-3xl px-4 py-2.5 text-[15px] leading-relaxed whitespace-pre-wrap",
                      m.mine ? "rounded-br-lg bg-ink text-white" : "rounded-bl-lg bg-card",
                    )}
                  >
                    {m.author && <div className={cn("mb-0.5 text-xs", m.mine ? "text-white/60" : "text-muted-foreground")}>{m.author}</div>}
                    {m.replyLabel && <div className={cn("mb-1 border-l-2 pl-2 text-xs", m.mine ? "text-white/70" : "text-muted-foreground")}>{m.replyLabel}</div>}
                    {m.photos}
                    <span className="break-words">{m.text}</span>
                    {m.onReply && (
                      <button type="button" onClick={m.onReply} className="mt-1 block text-xs font-medium text-primary hover:underline">
                        {t("broadcast.reply")}
                      </button>
                    )}
                    <div className={cn("mt-1 text-right text-[11px] tabular-nums", m.mine ? "text-white/50" : "text-muted-foreground")}>
                      {time.format(new Date(m.createdAt))}
                    </div>
                  </div>
                </div>
              )}
            </div>
          );
        })}
        <div ref={end} />
      </div>
      {aboveInput}
      {onSend && (
        <form
          className="flex shrink-0 items-end gap-2 rounded-[26px] bg-card p-1.5 pl-4"
          onSubmit={(e) => {
            e.preventDefault();
            void send();
          }}
        >
          <textarea
            ref={field}
            rows={1}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                void send();
              }
            }}
            maxLength={4000}
            placeholder={placeholder ?? t("support.chatPlaceholder")}
            className="max-h-40 min-h-10 flex-1 resize-none bg-transparent py-2 text-[15px] outline-none placeholder:text-muted-foreground"
          />
          <Button type="submit" size="icon" className="size-10 shrink-0 rounded-full" pending={pending} disabled={!text.trim()} aria-label={t("chat.send")}>
            <ArrowUp className="size-4" />
          </Button>
        </form>
      )}
    </div>
  );
}
