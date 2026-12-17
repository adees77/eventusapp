"use client";

/**
 * Minimal i18n (ru · ky · uz · en). To add a language (tg…):
 *  1. add messages/<code>.json (may miss keys: they fall back to Russian),
 *  2. register it in DICTIONARIES, LOCALES, DATE_LOCALES, PLURAL_ORDER and CONTENT_LOCALE below.
 * Content (seed texts, blog, legal) exists in ru/en only: `cl` / `l()` pick it (Kyrgyz and Uzbek read Russian).
 *
 * Plurals: "one|few|many" for Russian, "one|other" for English; Kyrgyz has one form.
 * Picked by Intl.PluralRules of the language the string came from. Use `tn(key, n)`.
 */
import { format as formatDate, parseISO, type Locale as DateLocale } from "date-fns";
import { enUS, ru as ruDate, uz as uzDate } from "date-fns/locale";
import { createContext, useCallback, useContext, useMemo, useState } from "react";
import en from "@/messages/en.json";
import ky from "@/messages/ky.json";
import ru from "@/messages/ru.json";
import uz from "@/messages/uz.json";
import type { ContentLocale, LText, Locale } from "@/lib/data/types";
import { kyDate } from "./ky-date";

import { DEFAULT_LOCALE, LOCALE_COOKIE, LOCALES } from "./locales";

export { DEFAULT_LOCALE, LOCALE_COOKIE, LOCALES };

type Dict = typeof ru;
type DeepPartial<T> = { [K in keyof T]?: T[K] extends string | readonly unknown[] ? T[K] : DeepPartial<T[K]> };

const DICTIONARIES: Record<Locale, DeepPartial<Dict>> = { ru, en, ky, uz };
export const DATE_LOCALES: Record<Locale, DateLocale> = { ru: ruDate, en: enUS, ky: kyDate, uz: uzDate };
const PLURAL_ORDER: Record<Locale, Intl.LDMLPluralRule[]> = {
  ru: ["one", "few", "many"],
  en: ["one", "other"],
  ky: ["one", "other"],
  uz: ["one", "other"],
};
export const CONTENT_LOCALE: Record<Locale, ContentLocale> = { ru: "ru", en: "en", ky: "ru", uz: "ru" };
/** Intl number/date formatting per language */
export const INTL_LOCALE: Record<Locale, string> = { ru: "ru-RU", en: "en-US", ky: "ky-KG", uz: "uz-Latn-UZ" };
type Join<K, P> = K extends string ? (P extends string ? `${K}.${P}` : never) : never;
type Paths<T> = {
  [K in keyof T]: T[K] extends string ? K : T[K] extends readonly unknown[] ? never : Join<K, Paths<T[K]>>;
}[keyof T];
type ListPaths<T> = {
  [K in keyof T]: T[K] extends readonly string[] ? K : T[K] extends string ? never : Join<K, ListPaths<T[K]>>;
}[keyof T];
export type MessageKey = Paths<Dict>;
export type ListKey = ListPaths<Dict>;
type Vars = Record<string, string | number>;

function lookup(dict: DeepPartial<Dict>, key: string): unknown {
  return key.split(".").reduce<unknown>((o, k) => (o as Record<string, unknown> | undefined)?.[k], dict);
}

function interpolate(s: string, vars?: Vars) {
  if (!vars) return s;
  for (const [k, v] of Object.entries(vars)) s = s.replaceAll(`{${k}}`, String(v));
  return s;
}

/** The string and the language it was found in (a missing translation falls back to Russian) */
function resolve(locale: Locale, key: string): [string, Locale] {
  const own = lookup(DICTIONARIES[locale], key);
  if (typeof own === "string") return [own, locale];
  return [(lookup(DICTIONARIES[DEFAULT_LOCALE], key) as string | undefined) ?? key, DEFAULT_LOCALE];
}

export function translate(locale: Locale, key: MessageKey, vars?: Vars): string {
  return interpolate(resolve(locale, key)[0], vars);
}

export function translatePlural(locale: Locale, key: MessageKey, n: number, vars?: Vars): string {
  const [raw, from] = resolve(locale, key);
  const forms = raw.split("|");
  const rule = new Intl.PluralRules(from).select(n);
  const idx = Math.max(0, PLURAL_ORDER[from].indexOf(rule));
  const form = forms[Math.min(idx === -1 ? forms.length - 1 : idx, forms.length - 1)] ?? forms[forms.length - 1];
  return interpolate(form, { n, ...vars });
}

interface I18nCtx {
  locale: Locale;
  /** the language of content texts (LText, blog, legal): Kyrgyz reads Russian */
  cl: ContentLocale;
  setLocale: (l: Locale) => void;
  t: (key: MessageKey, vars?: Vars) => string;
  tn: (key: MessageKey, n: number, vars?: Vars) => string;
  list: (key: ListKey) => string[];
  /** pick a localized seed text */
  l: (text: LText | undefined) => string;
  /** format money in som, tabular */
  money: (n: number) => string;
  num: (n: number) => string;
  /** format an ISO date (yyyy-MM-dd) with a date-fns pattern */
  date: (iso: string, pattern?: string) => string;
}

const Ctx = createContext<I18nCtx | null>(null);

export function I18nProvider({ initialLocale, children }: { initialLocale: Locale; children: React.ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>(initialLocale);

  const setLocale = useCallback((l: Locale) => {
    setLocaleState(l);
    document.cookie = `${LOCALE_COOKIE}=${l}; path=/; max-age=31536000; samesite=lax`;
    document.documentElement.lang = l;
  }, []);

  const value = useMemo<I18nCtx>(() => {
    const nf = new Intl.NumberFormat(INTL_LOCALE[locale]);
    const cl = CONTENT_LOCALE[locale];
    return {
      locale,
      cl,
      setLocale,
      t: (key, vars) => translate(locale, key, vars),
      tn: (key, n, vars) => translatePlural(locale, key, n, vars),
      list: (key) => ((lookup(DICTIONARIES[locale], key) ?? lookup(DICTIONARIES[DEFAULT_LOCALE], key)) as string[] | undefined) ?? [],
      l: (text) => (text ? (text[locale]?.trim() || text[cl] || text.ru) : ""),
      money: (n) => `${nf.format(n)} ${translate(locale, "common.som")}`,
      num: (n) => nf.format(n),
      date: (iso, pattern = "d MMMM") => formatDate(parseISO(iso), pattern, { locale: DATE_LOCALES[locale] }),
    };
  }, [locale, setLocale]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useI18n() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useI18n must be used inside <I18nProvider>");
  return ctx;
}

export const useT = () => useI18n().t;
