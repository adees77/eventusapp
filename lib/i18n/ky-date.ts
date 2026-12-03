import type { Locale as DateLocale, LocalizeFn } from "date-fns";
import { ru } from "date-fns/locale";

/**
 * date-fns has no Kyrgyz locale: the Russian one (same week start and formats) with Kyrgyz month and
 * weekday names. Relative times ("5 минут назад") stay Russian.
 */
const MONTHS = ["январь", "февраль", "март", "апрель", "май", "июнь", "июль", "август", "сентябрь", "октябрь", "ноябрь", "декабрь"];
const MONTHS_SHORT = ["янв", "фев", "мар", "апр", "май", "июн", "июл", "авг", "сен", "окт", "ноя", "дек"];
const DAYS = ["жекшемби", "дүйшөмбү", "шейшемби", "шаршемби", "бейшемби", "жума", "ишемби"];
const DAYS_SHORT = ["жш", "дш", "шш", "шр", "бш", "жм", "иш"];

const month: LocalizeFn<number> = (n, opts) => (opts?.width === "abbreviated" || opts?.width === "narrow" ? MONTHS_SHORT : MONTHS)[n];
const day: LocalizeFn<number> = (n, opts) => (opts?.width === "wide" ? DAYS : DAYS_SHORT)[n];

export const kyDate: DateLocale = {
  ...ru,
  code: "ky",
  localize: { ...ru.localize, month, day },
};
