"use client";

import { Languages } from "lucide-react";
import { useState } from "react";
import { inputClass } from "@/components/panel";
import type { Locale } from "@/lib/data/types";
import { LOCALES, useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";

/**
 * A text in every UI language, folded: the Russian field with a language pill; a tap on the pill rolls
 * out the other languages. An empty translation falls back to Russian in the app.
 */
export function LocalizedInput({
  value,
  onChange,
  maxLength = 60,
  placeholder,
}: {
  value: Record<Locale, string>;
  onChange: (v: Record<Locale, string>) => void;
  maxLength?: number;
  placeholder?: string;
}) {
  const { t } = useI18n();
  const others = LOCALES.filter((l) => l !== "ru");
  const filled = others.filter((l) => value[l]?.trim()).length;
  const [open, setOpen] = useState(false);
  const set = (loc: Locale, v: string) => onChange({ ...value, [loc]: v });

  return (
    <div className="flex flex-col gap-2">
      <span className="relative flex items-center">
        <input
          value={value.ru}
          onChange={(e) => set("ru", e.target.value)}
          placeholder={placeholder}
          required
          maxLength={maxLength}
          aria-label={t("lang.ru")}
          className={cn(inputClass, "pr-24")}
        />
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          title={t("acab.otherLanguages")}
          className={cn(
            "absolute right-1.5 flex h-7 items-center gap-1 rounded-full px-2.5 text-xs transition-colors",
            open ? "bg-ink text-white" : "bg-foreground/[0.06] text-text-secondary hover:bg-foreground/[0.1] hover:text-foreground",
          )}
        >
          <Languages className="size-3.5" strokeWidth={1.75} />
          RU
          <span className={cn("tabular-nums", open ? "text-sun" : "text-muted-foreground")}>
            {filled}/{others.length}
          </span>
        </button>
      </span>
      {open && (
        <div className="flex animate-rise flex-col gap-2">
          {others.map((loc) => (
            <span key={loc} className="relative flex items-center">
              <span className="pointer-events-none absolute left-3 w-7 text-xs font-medium text-muted-foreground uppercase">{loc}</span>
              <input
                value={value[loc] ?? ""}
                onChange={(e) => set(loc, e.target.value)}
                placeholder={value.ru}
                maxLength={maxLength}
                aria-label={t(`lang.${loc}`)}
                className={cn(inputClass, "pl-11")}
              />
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
