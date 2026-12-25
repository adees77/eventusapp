import { smallTalk, startsWithGreeting, withoutGreeting } from "@/lib/onboarding/parse";
import { parseISO } from "date-fns";
import { conversationLanguage, normalizeSpeech } from "./conversation-language";
import { parseSlots } from "./mock-agent";
import type { VendorChatReply, VendorChatRequest } from "./vendor-protocol";
import { usableKnowledge } from "./answer-check";

const STOP = new Set(["ваши", "вашей", "вашем", "какие", "какая", "какой", "сколько", "можно", "есть", "будет", "этого", "этот", "обычно", "например", "your", "what", "does", "have", "about"]);
/** Word stems of a question: the first five letters of every meaningful word */
const stems = (s: string) =>
  new Set(
    s
      .toLowerCase()
      .replace(/ё/g, "е")
      .split(/[^\p{L}\d]+/u)
      .filter((w) => w.length >= 4 && !STOP.has(w))
      .map((w) => w.slice(0, 5)),
  );
/** Words that mean the same thing in a client's question and in a saved one */
const SAME = [
  ["город", "выезж", "выезд", "иссык", "регио", "trave", "city", "citie"],
  ["предо", "аванс", "залог", "отмен", "возвр", "prepa", "cance", "depos"],
  ["заран", "брони", "запис", "ahead", "advan"],
  ["входи", "включ", "водит", "допол", "отдел", "inclu", "extra", "drive"],
  ["отлич", "хвали", "лучше", "почем", "speci", "bette"],
];
const widen = (xs: Set<string>) => {
  const out = new Set(xs);
  for (const group of SAME) if (group.some((g) => xs.has(g))) group.forEach((g) => out.add(g));
  return out;
};

/** The team's saved answer that fits the client's question best, if any fits */
export function findKnowledge(question: string, knowledge: { q: string; a: string }[]): { q: string; a: string } | null {
  const want = widen(stems(question));
  let best: { q: string; a: string } | null = null;
  let score = 0;
  for (const k of usableKnowledge(knowledge)) {
    const have = widen(stems(k.q));
    const n = [...want].filter((w) => have.has(w)).length;
    if (n > score) [best, score] = [k, n];
  }
  return score >= 2 ? best : null;
}

export function mockVendorReply(req: VendorChatRequest): Omit<VendorChatReply, "mode"> {
  const vendor = req.vendor;
  const messages = req.history.filter((m) => m.from === "client").map((m) => m.text);
  const raw = messages.at(-1) ?? "";
  const q = normalizeSpeech(withoutGreeting(raw));
  const lang = conversationLanguage(messages, req.locale);
  const L = (ru: string, en: string, ky: string, uz: string) => ({ ru, en, ky, uz })[lang];
  const greeting = startsWithGreeting(raw) ? L("Здравствуйте! ", "Hello! ", "Саламатсызбы! ", "Assalomu alaykum! ") : "";
  const say = (text: string, offerIds: string[] = [], questions?: string[]) => ({ text: greeting + text, offerIds, ...(questions && { questions }) });
  const social = smallTalk(raw);
  if (social === "hello") return say(L(
    `Рады, что вы написали в «${vendor.name}». Чем помочь?`,
    `Thanks for reaching out to ${vendor.name}. How can we help?`,
    `«${vendor.name}» командасына жазганыңызга кубанычтабыз. Эмне менен жардам берели?`,
    `${vendor.name} jamoasiga yozganingizdan xursandmiz. Qanday yordam bera olamiz?`,
  ));
  if (social === "thanks") return say(L("Пожалуйста, рады помочь.", "You're welcome. Happy to help.", "Ар дайым жардам берүүгө даярбыз.", "Arzimaydi, yordam bera olganimizdan xursandmiz."));
  const priceQuestion = /цен[ауы]|сто(и|ят)|прайс|поч[ёе]м|price|cost|how much|баас|канча|narx|qancha/.test(q);
  if (social === "how" && !priceQuestion && !/(?:свобод|услуг|нуж|ищу|заказ|брони|need|book|available|керек|бош|narx|kerak|bo'sh)|[0-9]/.test(q)) return say(L("Спасибо, у нас всё хорошо. А у вас как дела?", "Doing well, thanks. How are you?", "Рахмат, баары жакшы. Өзүңүз кандайсыз?", "Rahmat, yaxshimiz. Oʻzingiz qalaysiz?"));
  if (social === "who" && !priceQuestion) return say(L(
    `Я ИИ-ассистент команды «${vendor.name}». Команда видит переписку и может подключиться.`,
    `I'm ${vendor.name}'s AI assistant. The team can read the chat and join in.`,
    `Мен «${vendor.name}» командасынын ЖИ жардамчысымын. Команда бул чатты көрөт жана кошула алат.`,
    `Men ${vendor.name} jamoasining sunʼiy intellekt yordamchisiman. Jamoa chatni koʻrib, suhbatga qoʻshila oladi.`,
  ));

  const handoff = (question: string) => say(L(
    "Передам этот вопрос команде. Они смогут уточнить детали здесь, в чате.",
    "I'll pass that question to the team so they can clarify it here in the chat.",
    "Бул суроону командага өткөрөм. Алар ушул чаттан тактап беришет.",
    "Savolingizni jamoaga yetkazaman. Ular tafsilotlarni shu chatda aniqlashtirib berishadi.",
  ), [], [question.trim().slice(0, 300)]);
  if (/человек(ом|а)|с менеджером|позовите|human|speak to (?:the|a) team|адам менен|odam bilan|menejer bilan/.test(q)) return handoff(withoutGreeting(raw));

  const offers = [...vendor.offers].sort((a, b) => a.price - b.price);
  const slots = messages.reduce((all, message) => ({ ...all, ...parseSlots(message, req.today) }), {} as ReturnType<typeof parseSlots>);
  const date = slots.date ?? req.event?.date;
  const qty = slots.qty ?? 1;
  const matched = [...messages].reverse().map((m) => {
    const text = normalizeSpeech(m);
    return offers.find((o) => normalizeSpeech(o.title).length >= 3 && text.includes(normalizeSpeech(o.title)));
  }).find(Boolean);
  const inBudget = offers.filter((o) => slots.budget === undefined || o.price * qty <= slots.budget);
  const format = (price: number) => `${price.toLocaleString(lang)} ${L("сом", "som", "сом", "soʻm")}`;
  const dated = date ? parseISO(date) : null;
  const dateText = dated && Number.isFinite(dated.getTime()) ? new Intl.DateTimeFormat(lang, { day: "numeric", month: "long" }).format(dated) : date;
  const checked = (offer: (typeof offers)[number]) => date ? offer.availability?.find((a) => a.date === date)?.free : undefined;
  const unavailable = (offer: (typeof offers)[number]) => !!date && (offer.busyDates.includes(date) || (checked(offer) ?? Infinity) < qty);
  const availabilityQuestion = /свобод|занят|доступ|available|availability|бош|bandmi|bo'sh/.test(q);
  const ready = /заброн|оформить|брон(?:ь|ир)|\bbook\b|reserve|бронд|band qil/.test(q);
  const objection = /дорого|дешевле|дешёвле|не по бюджету|cheaper|expensive|кымбат|арзан|qimmat|arzon/.test(q);
  const known = findKnowledge(q, vendor.knowledge ?? []);
  if (known && !ready && !availabilityQuestion && !objection && conversationLanguage([known.a], "ru") === lang) {
    return say(known.a.trim().replace(/([^.!?…])$/, "$1."));
  }

  if (priceQuestion || ready || availabilityQuestion || objection) {
    if (!offers.length) return handoff(withoutGreeting(raw));
    if (!inBudget.length) return say(L(
      "В указанную сумму наши варианты не помещаются. Могу уточнить у команды, можно ли уменьшить объём услуги.",
      "Our listed options are above your budget. I can ask the team whether a smaller package is possible.",
      "Көрсөтүлгөн суммага ылайыктуу вариантыбыз жок. Кызматтын көлөмүн азайтууга болобу, командадан сурасам болот.",
      "Koʻrsatilgan byudjetga mos variantimiz yoʻq. Jamoa bilan kichikroq xizmat paketini aniqlashtirishim mumkin.",
    ));
    const fit = inBudget.filter((o) => !unavailable(o));
    const requestedUnavailable = matched && unavailable(matched);
    const offer = (matched && inBudget.includes(matched) && (!date || !requestedUnavailable) ? matched : undefined) ?? fit[0];
    if (!offer) return say(L(
      "На эту дату подходящих свободных вариантов нет. Есть другая дата, которую можно проверить?",
      "No suitable options are available for that date. Is there another date we can check?",
      "Бул күнгө ылайыктуу бош вариант жок. Башка күндү карап көрөлүбү?",
      "Bu sana uchun mos boʻsh variant yoʻq. Boshqa sanani tekshiramizmi?",
    ));
    if (availabilityQuestion && !date) return say(L("На какую дату проверить?", "What date should I check?", "Кайсы күндү текшерейин?", "Qaysi sanani tekshiray?"));
    const price = L(
      `«${offer.title}» — ${format(offer.price)} за ${offer.unit}.`,
      `“${offer.title}” is ${format(offer.price)} per ${offer.unit}.`,
      `«${offer.title}» — ${format(offer.price)} (${offer.unit}).`,
      `«${offer.title}» — ${format(offer.price)} (${offer.unit}).`,
    );
    const alternative = matched && offer.id !== matched.id ? L(
      "По запрошенному варианту сейчас нет совпадения по дате или бюджету. Вот ближайший вариант из нашего каталога: ",
      "The requested option doesn't fit the available date or budget. Here's a listed alternative: ",
      "Сураган вариантыңыз датага же бюджетке туура келбейт. Каталогубуздагы башка вариант: ",
      "Soʻralgan variant sana yoki byudjetga mos kelmadi. Katalogimizdagi muqobil variant: ",
    ) : "";
    const free = checked(offer);
    const calendar = date && (availabilityQuestion || ready)
      ? free !== undefined
        ? L(` На ${dateText} свободно: ${free}.`, ` Available on ${dateText}: ${free}.`, ` ${dateText} күнү бош: ${free}.`, ` ${dateText} kuni boʻsh: ${free} ta.`)
        : L(" На эту дату наличие пока не подтверждено.", "Availability for that date is not confirmed yet.", " Бул күнгө бош экендиги азырынча тактала элек.", " Bu sana uchun mavjudligi hali tasdiqlanmagan.")
      : "";
    const next = ready ? L(
      " Запрос на бронь можно отправить через карточку.",
      " You can send a booking request from the card.",
      " Брондоого өтүнмөнү карточкадан жөнөтсөңүз болот.",
      " Band qilish soʻrovini kartochkadan yuborishingiz mumkin.",
    ) : !date ? L(" На какую дату вам нужно?", " What date do you need?", " Кайсы күнгө керек?", " Qaysi sanaga kerak?") : "";
    return say(alternative + price + calendar + next, [offer.id], availabilityQuestion && date && free === undefined ? [withoutGreeting(raw).slice(0, 300)] : undefined);
  }

  if (/\?|выезж|можно ли|есть ли|do you|can you|барасыз|болобу|borasiz|mumkin/.test(q)) return handoff(withoutGreeting(raw));
  return say(date ? L("Что для вас важнее всего в услуге?", "What matters most to you about the service?", "Кызматта сиз үчүн эң маанилүүсү эмне?", "Xizmatda siz uchun eng muhimi nima?") :
    L("Подскажите, к какому событию подбираете услугу?", "What kind of event are you planning?", "Кандай иш-чарага кызмат издеп жатасыз?", "Qanday tadbir uchun xizmat izlayapsiz?"));
}
