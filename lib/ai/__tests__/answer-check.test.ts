import { describe, expect, it } from "vitest";
import { isRealAnswer, isRequestToAssistant, usableKnowledge } from "../answer-check";

describe("answer check", () => {
  it("catches requests to write it for the vendor", () => {
    for (const s of [
      "можешь сам напсать за меня",
      "Можешь сам написать за меня",
      "бля не знаю сам придумай что-нибудь",
      "напиши описание сам",
      "Напишите за меня",
      "проанализируй мой профиль",
      "write it for me",
      "өзүңүз жазып бериңиз",
      "o'zing yozib ber",
    ])
      expect(isRealAnswer(s), s).toBe(false);
    expect(isRequestToAssistant("можешь сам записать за меня")).toBe(true);
  });

  it("keeps real answers", () => {
    for (const s of [
      "Да.",
      "У меня бронируют за две-три недели обычно до свадьбы. Иногда за год.",
      "Ну короче у меня кортеж свой, 25 машин, все гелики. Водители входят в цену.",
      "никакие",
      "Пишем сценарий вместе с молодожёнами",
      "Кортежи из Mercedes G-Class в Бишкеке",
    ])
      expect(isRealAnswer(s), s).toBe(true);
  });

  it("drops junk from the knowledge clients hear", () => {
    const k = usableKnowledge([
      { q: "Цена?", a: "10 000 сом" },
      { q: "Чем отличаетесь?", a: "не знаю сам придумай" },
      { q: "Предоплата?", a: "" },
    ]);
    expect(k.map((x) => x.a)).toEqual(["10 000 сом"]);
  });
});

import { findKnowledge } from "../vendor-mock";

describe("scripted vendor reply finds the team's answer", () => {
  const knowledge = [
    { q: "Выезжаете ли вы в другие города, например на Иссык-Куль, и сколько это стоит?", a: "Да." },
    { q: "Какие условия предоплаты и отмены вы предлагаете?", a: "Предоплата 30%, отмена за неделю." },
    { q: "Чем вы отличаетесь от других?", a: "бля не знаю сам придумай что-нибудь" },
  ];
  it("matches by meaning, not by exact words", () => {
    expect(findKnowledge("вы в другие города выезжаете?", knowledge)?.a).toBe("Да.");
    expect(findKnowledge("а можно поехать на иссык-куль?", knowledge)?.a).toBe("Да.");
    expect(findKnowledge("какой аванс нужен?", knowledge)?.a).toContain("30%");
  });
  it("never answers with junk and not for unrelated questions", () => {
    expect(findKnowledge("чем вы лучше других?", knowledge)).toBe(null);
    expect(findKnowledge("сколько стоит?", knowledge)).toBe(null);
  });
});

import { cleanSpeech, draftDescription, draftTagline } from "../vendor-draft";

describe("drafts written for the vendor", () => {
  it("takes voice filler out", () => {
    const t = cleanSpeech("Ну короче у меня кортеж свой, да, там 25 машин, все гелики. Вот, то есть делаю кортежи из геликов");
    expect(t).toBe("У меня кортеж свой, 25 машин, все гелики. Делаю кортежи из геликов.");
  });
  it("writes from facts only and skips requests", () => {
    const f = {
      name: "АдисКарс",
      category: "Кортежи",
      city: "Бишкек",
      services: [{ title: "Кортеж из 5 геликов" }],
      answers: [
        { q: "Что входит?", a: "Ну короче у меня 25 машин, все гелики, три водителя входят" },
        { q: "Чем отличаетесь?", a: "бля не знаю сам придумай что-нибудь" },
      ],
    };
    expect(draftTagline(f)).toBe("Кортежи, Бишкек — кортеж из 5 геликов");
    const d = draftDescription(f)!;
    expect(d).toContain("25 машин");
    expect(d).not.toContain("придумай");
    expect(draftDescription({ name: "X" })).toBe(null);
  });
});
