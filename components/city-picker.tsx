"use client";

import { ChevronDown, MapPin, Search } from "lucide-react";
import { useMemo, useState } from "react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { CITY_NAMES, searchCities } from "@/lib/data/cities";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";

/** How many cities the list shows before «ещё N» when nothing is typed */
const FIRST = 14;

/**
 * A city of Kyrgyzstan: a search field and the matching cities as pills in a row. One letter shows the
 * cities on that letter; a name that only contains the text comes after the ones that start with it.
 */
export function CityList({ value, onChange, autoFocus }: { value: string; onChange: (id: string) => void; autoFocus?: boolean }) {
  const { t, l } = useI18n();
  const [query, setQuery] = useState("");
  const [all, setAll] = useState(false);
  const found = useMemo(() => searchCities(query), [query]);
  // the chosen city stays in view even when the list is folded
  const shown = query || all ? found : [...found.filter((c) => c.id === value), ...found.filter((c) => c.id !== value).slice(0, FIRST)];
  const more = query || all ? 0 : found.length - shown.length;

  return (
    <div className="flex flex-col gap-3">
      <label className="flex h-11 items-center gap-2.5 rounded-full bg-foreground/[0.045] px-4 focus-within:bg-foreground/[0.07]">
        <Search className="size-4 shrink-0 text-muted-foreground" strokeWidth={1.75} />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t("common.citySearch")}
          autoFocus={autoFocus}
          enterKeyHint="done"
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              if (found[0]) onChange(found[0].id);
            }
          }}
          className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
        />
      </label>
      {shown.length ? (
        <div className="flex flex-wrap gap-2">
          {shown.map((c) => (
            <button
              key={c.id}
              type="button"
              aria-pressed={value === c.id}
              onClick={() => onChange(c.id)}
              className={cn(
                "h-9 rounded-full px-3.5 text-sm whitespace-nowrap transition-colors",
                value === c.id ? "bg-ink text-white" : "bg-foreground/[0.045] text-text-secondary hover:bg-foreground/[0.08] hover:text-foreground",
              )}
            >
              {l(c.name)}
            </button>
          ))}
          {more > 0 && (
            <button
              type="button"
              onClick={() => setAll(true)}
              className="h-9 rounded-full px-3.5 text-sm text-primary transition-colors hover:bg-primary/10"
            >
              {t("common.cityMore", { n: more })}
            </button>
          )}
        </div>
      ) : (
        <p className="px-1 text-sm text-muted-foreground">{t("common.cityNone")}</p>
      )}
    </div>
  );
}

/** The same list in a dropdown, for forms where a city is one field among many */
export function CityPicker({ value, onChange, className }: { value: string; onChange: (id: string) => void; className?: string }) {
  const { t, l } = useI18n();
  const [open, setOpen] = useState(false);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        render={
          <button
            type="button"
            className={cn(
              "flex h-11 w-full items-center gap-2 rounded-xl bg-foreground/[0.045] px-3.5 text-left text-sm transition-colors hover:bg-foreground/[0.07]",
              className,
            )}
          />
        }
      >
        <MapPin className="size-4 shrink-0 text-muted-foreground" strokeWidth={1.75} />
        <span className={cn("min-w-0 flex-1 truncate", !CITY_NAMES[value] && "text-muted-foreground")}>
          {CITY_NAMES[value] ? l(CITY_NAMES[value]) : t("common.cityPick")}
        </span>
        <ChevronDown className="size-4 shrink-0 text-muted-foreground" strokeWidth={1.75} />
      </PopoverTrigger>
      <PopoverContent className="max-h-[min(70vh,480px)] w-[min(92vw,420px)] overflow-y-auto p-3" align="start">
        <CityList
          value={value}
          autoFocus
          onChange={(id) => {
            onChange(id);
            setOpen(false);
          }}
        />
      </PopoverContent>
    </Popover>
  );
}
