import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { streamVendorSelfMock } from "../vendor-self-mock";
import type { ChatContentBlock, ChatContext, ChatMessage } from "../protocol";

const ctx = { locale: "ru", today: "2026-12-19", persona: "vendor" } as unknown as ChatContext;
const profile = {
  name: "АдисКарс",
  category: "Кортежи",
  city: "Бишкек",
  services: [{ id: "o1", title: "Кортеж из геликов", price: 40000, unit: "мероприятие" }],
  saved_answers: [{ q: "Что входит в цену?", a: "Ну короче у меня 25 машин, все гелики, три водителя входят в цену" }],
  pending_client_questions: [],
};

async function turn(messages: ChatMessage[]) {
  let done: { content: ChatContentBlock[] } | null = null;
  for await (const e of streamVendorSelfMock(messages, ctx)) if (e.type === "done") done = e as unknown as { content: ChatContentBlock[] };
  return done!.content;
}

describe("scripted vendor assistant", () => {
  const start: ChatMessage[] = [
    { role: "user", content: "Привет" },
    { role: "assistant", content: [{ type: "text", text: "Смотрю ваш профиль." }, { type: "tool_use", id: "t1", name: "get_my_profile", input: {} }] },
    { role: "user", content: [{ type: "tool_result", tool_use_id: "t1", content: JSON.stringify(profile) }] },
    { role: "assistant", content: [{ type: "text", text: "Здравствуйте! Чем вы отличаетесь от других — что чаще всего хвалят клиенты?" }] },
  ];

  it("writes the text itself instead of saving «напиши за меня»", async () => {
    const out = await turn([...start, { role: "user", content: "можешь сам написать за меня" }]);
    const use = out.find((b) => b.type === "tool_use");
    expect(use && use.type === "tool_use" && use.name).toBe("update_profile");
    const input = (use as { input: { description: string; tagline: string } }).input;
    expect(input.description).toContain("25 машин");
    expect(input.description).not.toMatch(/за меня|напиши/i);
    expect(out.some((b) => b.type === "tool_use" && b.name === "save_answer")).toBe(false);
  });

  it("still saves a real answer", async () => {
    const out = await turn([...start, { role: "user", content: "Машины всегда чистые и водители в костюмах" }]);
    expect(out.some((b) => b.type === "tool_use" && b.name === "save_answer")).toBe(true);
  });
});
