import { describe, expect, it } from "vitest";
import { searchCities } from "@/lib/data/cities";
import { parseCity, parseName, smallTalk } from "../parse";

describe("small talk", () => {
  it("knows greetings in four languages", () => {
    for (const s of ["Привет", "здравствуйте!", "Саламатсызбы", "Assalomu alaykum", "Hello", "Добрый день"]) expect(smallTalk(s)).toBe("hello");
    expect(smallTalk("как дела?")).toBe("how");
    expect(smallTalk("Кандайсыз")).toBe("how");
    expect(smallTalk("Рахмат")).toBe("thanks");
    expect(smallTalk("а ты кто?")).toBe("who");
    expect(smallTalk("сколько стоит зал?")).toBe("question");
    expect(smallTalk("Айгерим")).toBe(null);
  });

  it("does not take a greeting for a name", () => {
    expect(parseName("Привет")).toBe(null);
    expect(parseName("Привет, я Айгерим")).toBe("Айгерим");
    expect(parseName("Салам, менин атым Нурбек")).toBe("Нурбек");
    expect(parseName("да")).toBe(null);
    expect(parseName("как дела?")).toBe(null);
  });
});

describe("cities", () => {
  it("finds any city of Kyrgyzstan in a sentence", () => {
    expect(parseCity("свадьба в Караколе")).toBe("karakol");
    expect(parseCity("мы из Джалал-Абада")).toBe("jalal-abad");
    expect(parseCity("в Бишкеке 200 гостей")).toBe("bishkek");
    expect(parseCity("200 гостей, 15 августа")).toBe(null);
  });

  it("puts names that start with the text first", () => {
    const k = searchCities("к").map((c) => c.name.ru);
    expect(k.length).toBeGreaterThan(5);
    expect(k.every((n) => n.toLowerCase().split(/[- ]/).some((w) => w.startsWith("к")))).toBe(true);
    expect(searchCities("абад").map((c) => c.id)).toContain("jalal-abad");
    expect(searchCities("tal")[0].id).toBe("talas");
  });
});
