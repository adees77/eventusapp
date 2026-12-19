"use client";

import { ChevronDown } from "lucide-react";
import { useState } from "react";
import { inputClass } from "@/components/panel";
import { CURRENCIES, type CurrencyCode, toSom } from "@/config/currency";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";

/**
 * An amount the platform keeps in som, typed in any currency: a tap on the currency pill rolls out
 * the others; a foreign amount shows what it is in som and is saved converted.
 * `value` / `onChange` carry som as text ("" = empty).
 */
export function MoneyInput({ value, onChange, placeholder = "0" }: { value: string; onChange: (som: string) => void; placeholder?: string }) {
  const { t, money } = useI18n();
  const [code, setCode] = useState<CurrencyCode>("KGS");
  const [amount, setAmount] = useState(value);
  const [open, setOpen] = useState(false);
  const cur = CURRENCIES.find((c) => c.code === code)!;

  const emit = (text: string, c: CurrencyCode) => {
    const n = Number(text.replace(",", "."));
    onChange(text.trim() === "" || !Number.isFinite(n) ? "" : String(toSom(Math.max(0, n), c)));
  };

  return (
    <div className="flex flex-col gap-2">
      <span className="relative flex items-center">
        <input
          type="text"
          inputMode="decimal"
          value={amount}
          placeholder={placeholder}
          onChange={(e) => {
            const v = e.target.value.replace(/[^\d.,]/g, "");
            setAmount(v);
            emit(v, code);
          }}
          className={cn(inputClass, "pr-24 tabular-nums")}
        />
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          aria-label={t("acab.currency")}
          className={cn(
            "absolute right-1.5 flex h-7 items-center gap-1 rounded-full px-2.5 text-xs transition-colors",
            open ? "bg-ink text-white" : "bg-foreground/[0.06] text-text-secondary hover:bg-foreground/[0.1] hover:text-foreground",
          )}
        >
          {cur.sign}
          <ChevronDown className={cn("size-3.5 transition-transform", open && "rotate-180")} />
        </button>
      </span>
      {open && (
        <div className="flex animate-rise flex-wrap gap-1.5">
          {CURRENCIES.map((c) => (
            <button
              key={c.code}
              type="button"
              aria-pressed={c.code === code}
              onClick={() => {
                setCode(c.code);
                setOpen(false);
                emit(amount, c.code);
              }}
              className={cn(
                "h-8 rounded-full px-3 text-xs transition-colors",
                c.code === code ? "bg-ink text-white" : "bg-foreground/[0.05] text-text-secondary hover:bg-foreground/[0.09]",
              )}
            >
              {c.code} · {c.sign}
            </button>
          ))}
        </div>
      )}
      {code !== "KGS" && value !== "" && <span className="px-1 text-xs text-muted-foreground">≈ {money(Number(value))}</span>}
    </div>
  );
}
