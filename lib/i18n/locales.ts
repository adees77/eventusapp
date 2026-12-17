import type { Locale } from "@/lib/data/types";

/** Plain constants, importable from server code too (lib/i18n/index.tsx is a client module) */
export const LOCALES: Locale[] = ["ru", "ky", "uz", "en"];
export const DEFAULT_LOCALE: Locale = "ru";
export const LOCALE_COOKIE = "eventus-locale";
