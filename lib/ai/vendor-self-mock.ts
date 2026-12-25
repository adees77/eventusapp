import "server-only";
import { conversationLanguage } from "./conversation-language";
import { smallTalk } from "@/lib/onboarding/parse";
import { isRealAnswer, isRequestToAssistant } from "./answer-check";
import { draftDescription, draftTagline, type DraftFacts } from "./vendor-draft";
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
  ky: [
    "Негизги бааңызга эмне кирет, эмнеси өзүнчө төлөнөт?",
    "Кардарлар сизди майрамга канча убакыт калганда брондошот?",
    "Башка шаарларга, мисалы Ысык-Көлгө барасызбы, ал канча турат?",
    "Алдын ала төлөм жана жокко чыгаруу шарттарыңыз кандай?",
    "Башкалардан эмнеңиз менен айырмаланасыз — кардарлар эмнени көбүрөөк мактайт?",
  ],
  uz: [
    "Asosiy narxingizga nimalar kiradi, nimalar alohida to'lanadi?",
    "Mijozlar sizni bayramdan qancha oldin band qilishadi?",
    "Boshqa shaharlarga, masalan Issiqko'lga borasizmi, bu qancha turadi?",
    "Oldindan to'lov va bekor qilish shartlaringiz qanday?",
    "Boshqalardan nimangiz bilan farq qilasiz — mijozlar nimani ko'proq maqtashadi?",
  ],
};

type Lang = keyof typeof QUESTIONS;

const PHRASES: Record<Lang, Record<"hello" | "how" | "thanks" | "who" | "question" | "unsure" | "back" | "look" | "pending" | "posted" | "added" | "saved" | "covered" | "wrote" | "noInvent" | "needFacts" | "profileSaved", string>> = {
  ru: {
    wrote: "Написал за вас и сохранил в профиль — поправьте, если что-то не так:",
    noInvent: "Придумывать факты за вас не буду — клиенты спросят именно о вас. Но из того, что вы уже рассказали, написал описание профиля:",
    needFacts: "Чтобы написать хорошо, мне нужно пару фактов: чем занимаетесь, сколько у вас машин или людей, что входит в цену.",
    profileSaved: "Сохранил в профиль.",
    hello: "Здравствуйте! Рад вас слышать.",
    how: "Спасибо, всё хорошо. Давайте сделаем так, чтобы клиенты получали ответы сразу.",
    thanks: "Пожалуйста, обращайтесь.",
    who: "Я ваш помощник: собираю ответы на вопросы клиентов, чтобы ИИ в ваших чатах отвечал за вас, и делаю публикации из фото.",
    question: "Хороший вопрос. Подробно отвечу, когда подключат полноценный ИИ, а пока помогу собрать ответы для клиентов.",
    unsure: "Ничего страшного, к этому можно вернуться позже.",
    back: "Тогда такой вопрос:",
    look: "Смотрю ваш профиль.",
    pending: "Клиенты спрашивали: «{q}». Что им отвечать?",
    posted: "Готово, публикация уже в ленте.",
    added: "Добавил «{x}» в ваши направления.",
    saved: "Записал.",
    covered: "Основное собрали. Присылайте фото в любое время — сделаю публикацию.",
  },
  en: {
    wrote: "Written for you and saved to your profile — edit anything that's off:",
    noInvent: "I won't make up facts for you — clients will ask about you. But from what you've told me, I wrote your profile description:",
    needFacts: "To write it well I need a couple of facts: what you do, how many cars or people you have, what the price includes.",
    profileSaved: "Saved to your profile.",
    hello: "Hello! Good to hear from you.",
    how: "Thanks, all good. Let's make sure clients get answers right away.",
    thanks: "You're welcome.",
    who: "I'm your assistant: I collect answers to clients' questions so the AI in your chats can reply for you, and I make posts from your photos.",
    question: "Good question. I'll answer it in full once the full AI is connected; for now I'll help collect answers for clients.",
    unsure: "No problem, we can come back to it later.",
    back: "Then here's another one:",
    look: "Let me look at your profile.",
    pending: "Clients asked: «{q}». What should I answer them?",
    posted: "Done, the post is in the feed.",
    added: "Added «{x}» to your directions.",
    saved: "Saved.",
    covered: "That covers the main questions. Send photos any time — I'll make a post.",
  },
  ky: {
    wrote: "Сиз үчүн жазып, профилге сактадым — туура эмес жери болсо оңдоп коюңуз:",
    noInvent: "Сиз үчүн фактыларды ойлоп таппайм — кардарлар так сиз тууралуу сурашат. Бирок айтканыңыздан профилдин сүрөттөмөсүн жаздым:",
    needFacts: "Жакшы жазыш үчүн бир-эки факт керек: эмне менен алектенесиз, канча машина же адам бар, баага эмне кирет.",
    profileSaved: "Профилге сактадым.",
    hello: "Саламатсызбы! Сизди угуп турганыма кубанычтамын.",
    how: "Рахмат, баары жакшы. Кардарлар жоопту дароо алгыдай кылалы.",
    thanks: "Эч нерсе эмес, кайрылыңыз.",
    who: "Мен сиздин жардамчыңызмын: кардарлардын суроолоруна жооп чогултам, ошондо чаттарыңыздагы ИИ сиздин ордуңузга жооп берет. Сүрөттөрдөн жарыя да жасайм.",
    question: "Жакшы суроо. Толук ИИ туташканда кеңири жооп берем, азырынча кардарлар үчүн жооптарды чогултууга жардам берем.",
    unsure: "Эч нерсе эмес, буга кийин кайра келсек болот.",
    back: "Анда мындай суроо:",
    look: "Профилиңизди карап жатам.",
    pending: "Кардарлар сурашкан: «{q}». Аларга эмне деп жооп берели?",
    posted: "Даяр, жарыя лентада.",
    added: "«{x}» багыттарыңызга кошулду.",
    saved: "Жазып алдым.",
    covered: "Негизгисин чогулттук. Каалаган убакта сүрөт жибериңиз — жарыя жасайм.",
  },
  uz: {
    wrote: "Siz uchun yozib, profilga saqladim — noto'g'ri joyi bo'lsa tuzatib qo'ying:",
    noInvent: "Siz uchun faktlarni o'ylab topmayman — mijozlar aynan siz haqingizda so'rashadi. Lekin aytganlaringizdan profil tavsifini yozdim:",
    needFacts: "Yaxshi yozish uchun bir-ikki fakt kerak: nima bilan shug'ullanasiz, nechta mashina yoki odam bor, narxga nima kiradi.",
    profileSaved: "Profilga saqladim.",
    hello: "Assalomu alaykum! Sizni eshitganimdan xursandman.",
    how: "Rahmat, hammasi yaxshi. Mijozlar javobni darhol olishsin.",
    thanks: "Arzimaydi, murojaat qiling.",
    who: "Men sizning yordamchingizman: mijozlar savollariga javoblarni yig'aman, shunda chatlaringizdagi AI siz uchun javob beradi. Rasmlardan post ham qilaman.",
    question: "Yaxshi savol. To'liq AI ulanganda batafsil javob beraman, hozircha mijozlar uchun javoblarni yig'ishga yordam beraman.",
    unsure: "Hechqisi yo'q, bunga keyinroq qaytamiz.",
    back: "Unda bunday savol:",
    look: "Profilingizni ko'ryapman.",
    pending: "Mijozlar so'rashgan: «{q}». Ularga nima deb javob beraylik?",
    posted: "Tayyor, post lentada.",
    added: "«{x}» yo'nalishlaringizga qo'shildi.",
    saved: "Yozib oldim.",
    covered: "Asosiylarini yig'dik. Istalgan vaqtda rasm yuboring — post qilaman.",
  },
};

const isToolMsg = (m: ChatMessage) => typeof m.content !== "string" && (m.content as ChatContentBlock[]).some((b) => b.type === "tool_result");

/** An answer as a client should read it: capital letter, single spaces, a full stop */
function tidy(s: string): string {
  const t = s.replace(/\s+/g, " ").replace(/\s+([,.!?])/g, "$1").trim();
  if (!t) return t;
  const cap = t[0].toUpperCase() + t.slice(1);
  return /[.!?…]$/.test(cap) ? cap : `${cap}.`;
}

/** What the assistant knows about the vendor: the profile it read, plus the answers saved in this chat */
function factsFrom(messages: ChatMessage[]): DraftFacts | null {
  let profile: Record<string, unknown> | null = null;
  const answers: { q: string; a: string }[] = [];
  for (const m of messages) {
    if (typeof m.content === "string") continue;
    for (const b of m.content as ChatContentBlock[]) {
      if (b.type === "tool_result" && typeof b.content === "string" && !profile) {
        try {
          const d = JSON.parse(b.content) as Record<string, unknown>;
          if (typeof d.name === "string" && Array.isArray(d.services)) profile = d;
        } catch {
          /* not the profile */
        }
      }
      if (b.type === "tool_use" && b.name === "save_answer") {
        const i = b.input as { question?: string; answer?: string };
        if (i.question && i.answer) answers.push({ q: i.question, a: i.answer });
      }
    }
  }
  if (!profile) return null;
  const saved = Array.isArray(profile.saved_answers) ? (profile.saved_answers as { q: string; a: string }[]) : [];
  return {
    name: String(profile.name),
    category: typeof profile.category === "string" ? profile.category : undefined,
    city: typeof profile.city === "string" ? profile.city : undefined,
    services: (profile.services as { title: string }[]).map((x) => ({ title: x.title })),
    answers: [...saved, ...answers],
  };
}

const lastText = (m?: ChatMessage) =>
  !m ? "" : typeof m.content === "string" ? m.content : (m.content as ChatContentBlock[]).map((b) => (b.type === "text" ? b.text : "")).join("");

export async function* streamVendorSelfMock(messages: ChatMessage[], ctx: ChatContext): AsyncGenerator<ChatEvent> {
  const userTurns = messages.filter((message) => message.role === "user" && !isToolMsg(message));
  const lang = conversationLanguage(userTurns.map(lastText), ctx.locale);
  const qs = QUESTIONS[lang];
  const P = PHRASES[lang];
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
    const data = JSON.parse(raw) as { pending?: string[]; posted?: number; added?: string; updated?: boolean; error?: string };
    if (data.pending?.length) text = P.pending.replace("{q}", data.pending[0]);
    else if (data.posted) text = P.posted;
    else if (data.added) text = P.added.replace("{x}", data.added);
    else if (data.updated) text = P.profileSaved;
    else if (data.error) text = P.needFacts;
    else {
      const prev = messages[messages.length - 2];
      const used = Array.isArray(prev?.content) ? (prev.content as ChatContentBlock[]).find((b) => b.type === "tool_use") : undefined;
      const profileRead = used?.type === "tool_use" && used.name === "get_my_profile";
      text = profileRead ? "" : P.saved;
    }
    if (!data.pending?.length && nextQ) text = `${text} ${nextQ}`.trim();
    else if (!data.pending?.length) text = `${text} ${P.covered}`.trim();
  } else if (!assistantTexts.length) {
    tool = { name: "get_my_profile", input: {} };
    text = [smallTalk(lastText(last)) === "hello" ? P.hello : "", P.look].filter(Boolean).join(" ");
  } else {
    const said = lastText(last);
    const kind = smallTalk(said);
    const unsure = /^(не знаю|хз|пока не знаю|билбейм|bilmayman|don'?t know|not sure)/i.test(said.trim());
    const prevQ = assistantTexts[assistantTexts.length - 1].match(/[^.!?]*\?/g)?.pop()?.replace(/^.*«|».*$/g, "").trim();
    const direction = /(также|ещё|еще|also)\s+(занимаемся|делаем|do|offer)\s+([\p{L} -]{3,40})/iu.exec(said)?.[3]?.trim();
    const facts = factsFrom(messages);
    if (ctx.unpostedPhotos && ctx.unpostedPhotos > 0) tool = { name: "create_post", input: { caption: tidy(said).slice(0, 600) } };
    else if (isRequestToAssistant(said) || (!isRealAnswer(said) && !kind && !unsure)) {
      // «напиши за меня» is a request, not an answer: write the profile text from their own words instead
      const description = facts && draftDescription(facts);
      const tagline = facts && draftTagline(facts);
      const factQuestion = !!prevQ && !/описан|о себе|расскаж|description|about you/i.test(prevQ);
      if (description && tagline) {
        tool = { name: "update_profile", input: { tagline, description } };
        text = `${factQuestion ? P.noInvent : P.wrote}\n\n«${tagline}»\n${description}`;
      } else text = `${P.needFacts}${prevQ ? ` ${P.back} ${prevQ}` : ""}`;
    }
    else if (kind && kind !== "question") text = `${P[kind]} ${prevQ ? `${P.back} ${prevQ}` : (nextQ ?? "")}`.trim();
    else if (kind === "question") text = `${P.question} ${prevQ ?? nextQ ?? ""}`.trim();
    else if (unsure) {
      const later = qs.find((q) => !asked.includes(q) && q !== prevQ);
      text = `${P.unsure} ${later ? `${P.back} ${later}` : P.covered}`;
    } else if (direction) tool = { name: "add_direction", input: { name: direction } };
    else if (prevQ) tool = { name: "save_answer", input: { question: prevQ.slice(0, 300), answer: tidy(said).slice(0, 1000) } };
    else text = nextQ ?? P.covered;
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
