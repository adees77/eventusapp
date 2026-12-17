import "server-only";
import type { ChatContentBlock, ChatContext, ChatEvent, ChatMessage } from "./protocol";

/**
 * The vendor's assistant without an AI key: a short scripted interview that still saves real answers,
 * adds directions and publishes posts through the same tools, so the flow works in a demo.
 */
const QUESTIONS = {
  ru: [
    "Что входит в вашу базовую цену, а что оплачивается отдельно?",
    "За сколько времени до праздника обычно бронируют вас?",
    "Выезжаете ли вы в другие города, например на Иссык-Куль, и сколько это стоит?",
    "Какие условия предоплаты и отмены вы предлагаете?",
    "Чем вы отличаетесь от других — что чаще всего хвалят клиенты?",
  ],
  en: [
    "What does your base price include, and what is paid extra?",
    "How far ahead do clients usually book you?",
    "Do you travel to other cities, e.g. Issyk-Kul, and what does it cost?",
    "What are your prepayment and cancellation terms?",
    "What sets you apart — what do clients praise most?",
  ],
};

const lastText = (m?: ChatMessage) =>
  !m ? "" : typeof m.content === "string" ? m.content : (m.content as ChatContentBlock[]).map((b) => (b.type === "text" ? b.text : "")).join("");

export async function* streamVendorSelfMock(messages: ChatMessage[], ctx: ChatContext): AsyncGenerator<ChatEvent> {
  const en = ctx.locale === "en";
  const qs = en ? QUESTIONS.en : QUESTIONS.ru;
  const last = messages[messages.length - 1];
  const isToolResult = typeof last.content !== "string" && (last.content as ChatContentBlock[]).some((b) => b.type === "tool_result");
  const assistantTexts = messages.filter((m) => m.role === "assistant").map(lastText);
  const asked = qs.filter((q) => assistantTexts.some((t) => t.includes(q)));
  const nextQ = qs.find((q) => !asked.includes(q));
  let text = "";
  let tool: { name: string; input: Record<string, unknown> } | null = null;

  if (isToolResult) {
    const result = (last.content as ChatContentBlock[]).find((b) => b.type === "tool_result");
    const raw = result && result.type === "tool_result" && typeof result.content === "string" ? result.content : "{}";
    const data = JSON.parse(raw) as { pending?: string[]; posted?: number; added?: string };
    if (data.pending?.length) text = en ? `Clients asked: «${data.pending[0]}». What should I answer them?` : `Клиенты спрашивали: «${data.pending[0]}». Что им отвечать?`;
    else if (data.posted) text = en ? "Done, the post is in the feed." : "Готово, публикация уже в ленте.";
    else if (data.added) text = en ? `Added «${data.added}» to your directions.` : `Добавил «${data.added}» в ваши направления.`;
    else text = en ? "Saved." : "Записал.";
    if (!data.pending?.length && nextQ) text += ` ${nextQ}`;
    else if (!data.pending?.length) text += en ? " That covers the main questions. Send photos any time — I'll make a post." : " Основное собрали. Присылайте фото в любое время — сделаю публикацию.";
  } else if (!assistantTexts.length) {
    tool = { name: "get_my_profile", input: {} };
    text = en ? "Let me look at your profile." : "Смотрю ваш профиль.";
  } else {
    const said = lastText(last);
    const prevQ = assistantTexts[assistantTexts.length - 1].match(/[^.!?]*\?/g)?.pop()?.replace(/^.*«|».*$/g, "").trim();
    const direction = /(также|ещё|еще|also)\s+(занимаемся|делаем|do|offer)\s+([\p{L} -]{3,40})/iu.exec(said)?.[3]?.trim();
    if (ctx.unpostedPhotos && ctx.unpostedPhotos > 0) tool = { name: "create_post", input: { caption: said.slice(0, 600) } };
    else if (direction) tool = { name: "add_direction", input: { name: direction } };
    else if (prevQ) tool = { name: "save_answer", input: { question: prevQ.slice(0, 300), answer: said.slice(0, 1000) } };
    else text = nextQ ?? (en ? "Tell me about your services." : "Расскажите о своих услугах.");
  }

  for (const w of text.split(/(\s+)/)) if (w) yield { type: "text", text: w };
  const content: ChatContentBlock[] = text ? [{ type: "text", text }] : [];
  if (tool) {
    yield { type: "tool", name: tool.name };
    content.push({ type: "tool_use", id: `toolu_mock_${Date.now().toString(36)}`, name: tool.name, input: tool.input });
  }
  if (!content.length) content.push({ type: "text", text: "…" });
  yield { type: "done", content, stop_reason: tool ? "tool_use" : "end_turn" };
}
