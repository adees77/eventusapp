import { format, parseISO } from "date-fns";
import { describe, expect, it } from "vitest";
import ky from "@/messages/ky.json";
import ru from "@/messages/ru.json";
import { CONTENT_LOCALE, LOCALES, translate, translatePlural } from "@/lib/i18n";
import { kyDate } from "@/lib/i18n/ky-date";

type Tree = { [k: string]: string | string[] | Tree };
function keys(o: Tree, p = ""): string[] {
  return Object.entries(o).flatMap(([k, v]) => (typeof v === "string" || Array.isArray(v) ? [`${p}${k}`] : keys(v, `${p}${k}.`)));
}
const vars = (s: string) => [...new Set(s.match(/\{\w+\}/g) ?? [])].sort().join();
const get = (o: Tree, key: string) => key.split(".").reduce<unknown>((x, k) => (x as Tree)?.[k], o);

describe("Kyrgyz", () => {
  it("is offered and reads Russian content", () => {
    expect(LOCALES).toContain("ky");
    expect(CONTENT_LOCALE.ky).toBe("ru");
  });

  it("has only keys that exist in Russian, with the same placeholders", () => {
    for (const k of keys(ky as Tree)) {
      const r = get(ru as Tree, k);
      expect(r, k).toBeDefined();
      const v = get(ky as Tree, k);
      if (typeof v === "string" && typeof r === "string") expect(vars(v), k).toBe(vars(r));
    }
  });

  it("translates, and falls back to Russian for a missing key with Russian plurals", () => {
    expect(translate("ky", "nav.feed")).toBe("Лента");
    expect(translate("ky", "landing.signIn")).toBe("Кирүү");
    // admin strings are not translated: Russian text with Russian plural forms
    expect(translate("ky", "acab.console")).toBe(translate("ru", "acab.console"));
    expect(translatePlural("ky", "admin.count", 5)).toBe(translatePlural("ru", "admin.count", 5));
    expect(translatePlural("ky", "common.guests", 5)).toBe("5 конок");
  });

  it("formats dates with Kyrgyz month names", () => {
    expect(format(parseISO("2027-06-14"), "d MMMM", { locale: kyDate })).toBe("14 июнь");
  });
});
