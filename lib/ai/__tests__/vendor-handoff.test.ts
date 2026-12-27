import { describe, expect, it } from "vitest";
import { prepareVendorHandoff } from "../vendor-handoff";

describe("vendor handoff", () => {
  it("queues the original question when the assistant promises a handoff without a marker", () => {
    const result = prepareVendorHandoff({ text: "Уточню у исполнителя." }, ["Есть детские кресла?"], "ru");
    expect(result.questions).toEqual(["Есть детские кресла?"]);
    expect(result.unconfirmedText).toMatch(/не удалось передать/);
  });

  it("keeps the actual product and quantity when the customer simply agrees to wait", () => {
    const result = prepareVendorHandoff(
      { text: "Хорошо, уточним у команды цену именно за 2 кг хлопка и напишем здесь." },
      ["Сколько стоит хлопок?", "Мне нужно 2 кг", "ладно вы уточните а я подожду"],
      "ru",
    );
    expect(result.questions).toEqual(["Сколько стоит хлопок? · Мне нужно 2 кг"]);
  });

  it("prefers the specific model question and provides a confirmation for a queued turn", () => {
    const result = prepareVendorHandoff({ text: "I don’t have that detail.", questions: ["Does the package include setup?"] }, ["What about setup?"], "en");
    expect(result.questions).toEqual(["Does the package include setup?"]);
    expect(result.confirmedText).toContain("Their answer will appear here.");
  });

  it("leaves an ordinary answer alone", () => {
    const result = prepareVendorHandoff({ text: "В цену входят два кресла." }, ["Что входит в цену?"], "ru");
    expect(result.questions).toEqual([]);
    expect(result.text).toBe("В цену входят два кресла.");
  });
});
