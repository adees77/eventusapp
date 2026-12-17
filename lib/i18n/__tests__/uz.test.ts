import { describe, expect, it } from "vitest";
import ru from "@/messages/ru.json";
import uz from "@/messages/uz.json";
import { CONTENT_LOCALE, LOCALES, translate, translatePlural } from "@/lib/i18n";

type Tree = { [k: string]: string | string[] | Tree };
function keys(o: Tree, p = ""): string[] {
  return Object.entries(o).flatMap(([k, v]) => (typeof v === "string" || Array.isArray(v) ? [`${p}${k}`] : keys(v, `${p}${k}.`)));
}
const vars = (s: string) => [...new Set(s.match(/\{\w+\}/g) ?? [])].sort().join();
const get = (o: Tree, key: string) => key.split(".").reduce<unknown>((x, k) => (x as Tree)?.[k], o);

describe("Uzbek", () => {
  it("is offered and reads Russian content", () => {
    expect(LOCALES).toContain("uz");
    expect(CONTENT_LOCALE.uz).toBe("ru");
  });

  it("has only keys that exist in Russian, with the same placeholders", () => {
    for (const k of keys(uz as Tree)) {
      const r = get(ru as Tree, k);
      expect(r, k).toBeDefined();
      const v = get(uz as Tree, k);
      if (typeof v === "string" && typeof r === "string") expect(vars(v), k).toBe(vars(r));
    }
  });

  it("covers the whole interface except the admin panel", () => {
    const missing = keys(ru as Tree).filter((k) => !/^(admin|acab|adminLogin)\./.test(k) && get(uz as Tree, k) === undefined);
    expect(missing).toEqual([]);
  });

  it("translates, with admin strings falling back to Russian", () => {
    expect(translate("uz", "nav.feed")).not.toBe(translate("ru", "nav.feed"));
    expect(translate("uz", "acab.console")).toBe(translate("ru", "acab.console"));
    expect(translatePlural("uz", "admin.count", 5)).toBe(translatePlural("ru", "admin.count", 5));
  });
});
