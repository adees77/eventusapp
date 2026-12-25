/**
 * DEMO: a rule-based stand-in for Claude, used when ANTHROPIC_API_KEY is not
 * set. It follows the same protocol and calls the same tools, so the UI and
 * the booking flow behave exactly like with the real model — only the
 * language understanding is simpler.
 */
import { smallTalk, startsWithGreeting, withoutGreeting } from "@/lib/onboarding/parse";
import { addDays, format, isBefore, parseISO, setDate, setMonth, startOfDay } from "date-fns";
import { enUS, ru, uz } from "date-fns/locale";
import { kyDate } from "@/lib/i18n/ky-date";
import { conversationLanguage, normalizeSpeech } from "./conversation-language";
import type { CategoryId, Locale } from "@/lib/data/types";
import type { ChatContentBlock, ChatContext, ChatEvent, ChatMessage } from "./protocol";
import type { AlternativeDate, AvailabilityResult, SearchResult, ToolName } from "./tool-defs";

// ── Parsing ────────────────────────────────────────────────────

const CATEGORY_PATTERNS: [CategoryId, RegExp][] = [
  ["cars", /кортеж|гелик|гелен|геленд|gelande|g-?class|g-?wagon|гелендваген|машин|авто(?!р)|лимузин|седан|motorcade|\bcars?\b|limo|унаа|kortej|mashina|avtomobil/i],
  ["halls", /зал|ресторан|банкет|площадк|тойкана|\bhall|venue|banquet|to[']yxona|\bzal\b|restoran/i],
  ["hosts", /ведущ|тамада|\bhost|\bmc\b|алып баруучу|башкаруучу|boshlovchi/i],
  ["photo", /фото|видео|оператор|съёмк|съемк|photo|video|film|tasma|suratga/i],
  ["decor", /декор|оформлен|флорист|цвет(ы|ов|ами)|арк[аиу]|decor|flower|florist|arch|bezak|bezat/i],
  ["music", /музык|музыкачы|musiqa|\bdj\b|диджей|групп[аыу]|скрип|квартет|певиц|band|music|violin|singer/i],
  ["cakes", /торт|tort|кенди|cake|candy/i],
  ["beauty", /визаж|макияж|причёск|прическ|makeup|make-up|hair|pardoz/i],
  ["attire", /плать|костюм|смокинг|dress|suit|tuxedo|ko[']ylak/i],
  ["traditional", /юрт|боз үй|чапан|калпак|кыз узатуу|сеп\b|yurt|chapan|kalpak/i],
  ["shows", /фейерверк|салют|шоу|огненн|fireworks|salute|show/i],
  ["furniture", /стул|стол(?!иц)|мебел|chair|table|furniture|стулдар|stul|mebel/i],
];

const MONTHS: Record<string, number> = {
  январ: 0, феврал: 1, март: 2, апрел: 3, ма: 4, июн: 5, июл: 6, август: 7, сентябр: 8, октябр: 9, ноябр: 10, декабр: 11,
  yanvar: 0, fevral: 1, mart: 2, aprel: 3, iyun: 5, iyul: 6, avgust: 7, sentabr: 8, sentyabr: 8, oktabr: 9, noyabr: 10, dekabr: 11,
  jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11,
};

function monthIndex(word: string): number | null {
  const w = word.toLowerCase();
  // longest prefix wins ("ма" must not shadow "март")
  const keys = Object.keys(MONTHS).sort((a, b) => b.length - a.length);
  for (const k of keys) if ((k === "ма" || k === "may") ? /^(ма[йя]|may)$/.test(w) : w.startsWith(k)) return MONTHS[k];
  return null;
}

function nextOccurrence(month: number, day: number, today: Date, year?: number): Date {
  if (year) return new Date(year, month, day);
  let d = setDate(setMonth(today, month), day);
  if (isBefore(d, today)) d = new Date(today.getFullYear() + 1, month, day);
  return d;
}

export interface Slots {
  category?: CategoryId;
  /** a specific model/item, matched against offer titles */
  query?: string;
  date?: string;
  guests?: number;
  qty?: number;
  budget?: number;
  city?: string;
}

export function parseSlots(text: string, todayIso: string): Slots {
  const t = normalizeSpeech(text).replace(/\s+/g, " ");
  const today = startOfDay(parseISO(todayIso));
  const s: Slots = {};

  for (const [cat, re] of CATEGORY_PATTERNS) {
    if (re.test(t)) {
      s.category = cat;
      break;
    }
  }

  if (/гелик|геленд|gelande|g-?class|g-?wagon|гелендваген/.test(t)) s.query = "G-Class";
  else if (/лимузин|limo/.test(t)) s.query = "лимузин";
  else if (/s-?class|эска/.test(t)) s.query = "S-Class";

  // dates: "14 июня [2027]", "june 14", "14.06[.2027]", "2027-06-14", "завтра", "послезавтра"
  let m = t.match(/(\d{4})-(\d{2})-(\d{2})/);
  if (m) s.date = `${m[1]}-${m[2]}-${m[3]}`;
  if (!s.date && (m = t.match(/\b(\d{1,2})[\s-]+([a-zа-яёңөү]{3,})\.?(?:\s+(\d{4}))?/i))) {
    const mi = monthIndex(m[2]);
    if (mi !== null) s.date = format(nextOccurrence(mi, +m[1], today, m[3] ? +m[3] : undefined), "yyyy-MM-dd");
  }
  if (!s.date && (m = t.match(/\b([a-z]{3,})\.?\s+(\d{1,2})(?:st|nd|rd|th)?\b/i))) {
    const mi = monthIndex(m[1]);
    if (mi !== null) s.date = format(nextOccurrence(mi, +m[2], today), "yyyy-MM-dd");
  }
  if (!s.date && (m = t.match(/\b(\d{1,2})[./](\d{1,2})(?:[./](\d{2,4}))?\b/))) {
    const y = m[3] ? (m[3].length === 2 ? 2000 + +m[3] : +m[3]) : undefined;
    const month = +m[2] - 1;
    if (month >= 0 && month < 12 && +m[1] >= 1 && +m[1] <= 31)
      s.date = format(nextOccurrence(month, +m[1], today, y), "yyyy-MM-dd");
  }
  if (!s.date && /послезавтра|day after tomorrow|бүрсүгүнү|indinga/.test(t)) s.date = format(addDays(today, 2), "yyyy-MM-dd");
  else if (!s.date && /завтра|tomorrow|эртең|ertaga/.test(t)) s.date = format(addDays(today, 1), "yyyy-MM-dd");

  if ((m = t.match(/(\d{2,4})\s*(?:гост|человек|чел\b|guests?|people|конок|mehmon|киши|kishi)/))) s.guests = +m[1];

  if (
    (m = t.match(/(\d{1,3})\s*(?:шт|штук|геликов|гелик|машин|авто|g-?class|g-?wagon|gelandewagen|cars?|стульев|столов|унаа|ta mashina|ta avtomobil)/)) ||
    (m = t.match(/(?:кортеж|motorcade)\s*(?:из|of)\s*(\d{1,3})/))
  )
    s.qty = +m[1];

  if ((m = t.match(/(?:до|бюджет|budget|under|up to|byudjet|budjet)\s*[:—–-]?\s*(\d[\d\s]*)\s*(тыс|k|миң|ming)?/)) ||
      (m = t.match(/(\d[\d\s]*)\s*(миң|ming|k)?\s*(?:сомго чейинки|сомго чейин|сомдон ашпаган|so['m]+gacha|gacha)/))) {
    const n = +m[1].replace(/\s/g, "");
    if (n) s.budget = m[2] ? n * 1000 : n;
  }

  if (/чолпон|иссык|issyk|cholpon/.test(t)) s.city = "cholpon-ata";
  else if (/(?<!\p{L})ош(то|ко|тон)?(?!\p{L})|\bosh(?:da|ga|dan)?\b/u.test(t)) s.city = "osh";
  else if (/бишкек|bishkek/.test(t)) s.city = "bishkek";

  return s;
}

// ── Helpers ────────────────────────────────────────────────────

const CAT_NAMES: Record<CategoryId, { ru: [string, string]; en: string }> = {
  // [nominative, accusative-ish for "нужен …"]
  cars: { ru: ["кортеж", "кортеж"], en: "motorcade" },
  halls: { ru: ["банкетный зал", "зал"], en: "banquet hall" },
  hosts: { ru: ["ведущий", "ведущего"], en: "host" },
  photo: { ru: ["фото и видео", "фото и видео"], en: "photo and video" },
  decor: { ru: ["декор", "декор"], en: "decor" },
  music: { ru: ["музыка", "музыкантов"], en: "music" },
  cakes: { ru: ["торт", "торт"], en: "cake" },
  beauty: { ru: ["визажист", "визажиста"], en: "makeup artist" },
  attire: { ru: ["платье или костюм", "платье или костюм"], en: "dress or suit" },
  traditional: { ru: ["той-атрибутика", "той-атрибутику"], en: "traditional items" },
  shows: { ru: ["шоу", "шоу"], en: "show" },
  furniture: { ru: ["мебель", "мебель"], en: "furniture" },
};

function textOf(m: ChatMessage): string {
  if (typeof m.content === "string") return m.content;
  if (!m.content) return "";
  return m.content.map((b) => (b.type === "text" ? b.text : "")).join(" ");
}

function isToolResultMessage(m: ChatMessage) {
  return m.role === "user" && Array.isArray(m.content) && m.content.some((b) => b.type === "tool_result");
}

const dateLocales = { ru, en: enUS, ky: kyDate, uz };
const numberLocales = { ru: "ru-RU", en: "en-US", ky: "ky-KG", uz: "uz-Latn-UZ" };

function fmtDate(iso: string, locale: Locale) {
  return format(parseISO(iso), locale === "en" ? "MMMM d" : "d MMMM", { locale: dateLocales[locale] });
}

function money(n: number, locale: Locale) {
  return `${new Intl.NumberFormat(numberLocales[locale]).format(n)} ${locale === "en" ? "som" : locale === "uz" ? "soʻm" : "сом"}`;
}

function plural(n: number, one: string, few: string, many: string) {
  const r = new Intl.PluralRules("ru").select(n);
  return r === "one" ? one : r === "few" ? few : many;
}

const textFor = (locale: Locale) => (ru: string, en: string, ky: string, uz: string) => ({ ru, en, ky, uz })[locale];

const localCategory: Record<CategoryId, { ky: string; uz: string }> = {
  cars: { ky: "кортеж", uz: "kortej" }, halls: { ky: "тойкана", uz: "toʻyxona" },
  hosts: { ky: "алып баруучу", uz: "boshlovchi" }, photo: { ky: "фото жана видео", uz: "foto va video" },
  decor: { ky: "жасалгалоо", uz: "bezak" }, music: { ky: "музыка", uz: "musiqa" },
  cakes: { ky: "торт", uz: "tort" }, beauty: { ky: "визажист", uz: "vizajist" },
  attire: { ky: "көйнөк же костюм", uz: "koʻylak yoki kostyum" }, traditional: { ky: "той жабдыктары", uz: "toʻy anjomlari" },
  shows: { ky: "шоу", uz: "shou" }, furniture: { ky: "эмерек", uz: "mebel" },
};

const SMALL = {
  ru: {
    hello: "Здравствуйте! Рада вас видеть.",
    helloName: "Здравствуйте, {name}! Рада вас видеть.",
    how: "Спасибо, у меня всё отлично — сегодня много праздников.",
    thanks: "Пожалуйста, мне приятно помочь.",
    who: "Я ассистент EVENTUS AI: подбираю исполнителей к празднику и проверяю, свободны ли они на вашу дату.",
    offer: "Расскажите, что празднуете и когда — подберу зал, кортеж, ведущего или фотографа.",
    more: "Что ещё подобрать к празднику?",
  },
  en: {
    hello: "Hello! Nice to see you.",
    helloName: "Hello, {name}! Nice to see you.",
    how: "Thanks, all good — lots of celebrations today.",
    thanks: "You're welcome, happy to help.",
    who: "I'm the EVENTUS AI assistant: I find vendors for your celebration and check they're free on your date.",
    offer: "Tell me what you're celebrating and when — I'll find a hall, motorcade, host or photographer.",
    more: "What else shall I find for the celebration?",
  },
  ky: {
    hello: "Саламатсызбы! Сизди көргөнүмө кубанычтамын.",
    helloName: "Саламатсызбы, {name}! Сизди көргөнүмө кубанычтамын.",
    how: "Рахмат, баары жакшы — бүгүн тойлор көп.",
    thanks: "Эч нерсе эмес, жардам бергеним кубаныч.",
    who: "Мен EVENTUS AI жардамчысымын: майрамыңызга аткаруучуларды тандап, алар сиздин күнүңүздө бош экенин текшерем.",
    offer: "Эмне майрамдайсыз жана качан — айтыңыз, зал, кортеж, алып баруучу же фотограф тандап берем.",
    more: "Майрамга дагы эмне тандап берейин?",
  },
  uz: {
    hello: "Assalomu alaykum! Sizni ko'rganimdan xursandman.",
    helloName: "Assalomu alaykum, {name}! Sizni ko'rganimdan xursandman.",
    how: "Rahmat, hammasi yaxshi — bugun to'ylar ko'p.",
    thanks: "Arzimaydi, yordam berganimdan xursandman.",
    who: "Men EVENTUS AI yordamchisiman: bayramingizga ijrochilarni tanlayman va ular sizning sanangizda bo'shligini tekshiraman.",
    offer: "Nimani va qachon nishonlayotganingizni ayting — zal, kortej, boshlovchi yoki fotograf topib beraman.",
    more: "Bayramga yana nima topib beray?",
  },
} as const;

let idCounter = 0;
const toolId = () => `toolu_mock_${Date.now().toString(36)}_${(idCounter++).toString(36)}`;

// ── Agent ──────────────────────────────────────────────────────

export interface MockTurn {
  text: string;
  toolUse?: { name: ToolName; input: Record<string, unknown> };
}

export function mockTurn(messages: ChatMessage[], ctx: ChatContext): MockTurn {
  const last = messages[messages.length - 1];
  const userTexts = messages.filter((m) => m.role === "user" && !isToolResultMessage(m)).map(textOf);
  const lastUserText = userTexts[userTexts.length - 1] ?? "";
  const locale = conversationLanguage(userTexts, ctx.locale);
  const L = textFor(locale);

  // 1) We just got tool results → summarise them
  if (isToolResultMessage(last)) {
    const block = (last.content as ChatContentBlock[]).find((b) => b.type === "tool_result");
    const prev = messages[messages.length - 2];
    const use = Array.isArray(prev?.content) ? prev.content.find((b) => b.type === "tool_use") : undefined;
    const raw = block && block.type === "tool_result" ? block.content : undefined;
    const json = typeof raw === "string" ? raw : Array.isArray(raw) ? raw.map((b) => (b.type === "text" ? b.text : "")).join("") : "{}";
    let data: unknown;
    try {
      data = JSON.parse(json);
    } catch {
      data = {};
    }
    if (use && use.type === "tool_use" && use.name === "search_vendors") {
      return { text: summariseSearch(data as SearchResult, locale, ctx) };
    }
    if (use && use.type === "tool_use" && use.name === "check_availability") {
      const a = data as AvailabilityResult;
      const free = a.offers?.reduce((s, o) => s + o.free, 0) ?? 0;
      return {
        text: L(
          `У ${a.name} на ${fmtDate(a.date, "ru")} свободно ${free} ${plural(free, "единица", "единицы", "единиц")}.`,
          `${a.name} has ${free} units free on ${fmtDate(a.date, "en")}.`,
          `${fmtDate(a.date, "ky")} күнү ${a.name} кызматында ${free} орун бош.`,
          `${fmtDate(a.date, "uz")} kuni ${a.name} xizmatida ${free} ta joy bo‘sh.`,
        ),
      };
    }
    return { text: L("Готово. Что ещё подобрать?", "Done. What else can I find for you?", "Дагы эмне тандап берейин?", "Yana nima topib beray?") };
  }

  // 2) Read slots: latest message has priority, earlier ones fill gaps
  const latest = parseSlots(lastUserText, ctx.today);
  const merged: Slots = {};
  for (const t of userTexts) Object.assign(merged, stripUndefined(parseSlots(t, ctx.today)));
  Object.assign(merged, stripUndefined(latest));

  const latestHasInfo = Object.keys(stripUndefined(latest)).length > 0;
  const alreadySearched = messages.some(
    (m) => m.role === "assistant" && Array.isArray(m.content) && m.content.some((b) => b.type === "tool_use"),
  );
  const date = merged.date ?? ctx.event?.date ?? ctx.plannerDate ?? undefined;
  const guests = merged.guests ?? ctx.event?.guests;

  const kind = smallTalk(lastUserText);
  const first = ctx.userName?.split(" ")[0];
  const phrases = SMALL[locale];
  const hello = first ? phrases.helloName.replace("{name}", first) : phrases.hello;
  const greeting = startsWithGreeting(lastUserText) ? hello + " " : "";
  if (kind && kind !== "question" && !latestHasInfo) {
    if (kind === "hello") return { text: `${hello} ${alreadySearched ? phrases.more : phrases.offer}` };
    return { text: greeting + phrases[kind] };
  }

  const request = withoutGreeting(lastUserText);
  const budget = merged.budget ?? ctx.event?.budget;
  if (/дорого|не хватает денег|без кредит|too expensive|without a loan|кымбат|кредитсиз|qimmat|kreditsiz/i.test(request) && !latest.budget) {
    if (budget) return { text: greeting + L(
      "Учту ваш лимит. Можно сократить объём услуги или убрать то, без чего праздник обойдётся.",
      "I'll keep your limit in mind. We can reduce the scope or leave out optional extras.",
      "Бюджетиңизди эске алам. Кызматтын көлөмүн азайтып же кошумча нерселерден баш тартсак болот.",
      "Byudjet chegarangizni hisobga olaman. Xizmat hajmini kamaytirish yoki ortiqcha qoʻshimchalardan voz kechish mumkin.",
    ) };
    return { text: greeting + L(
      "Давайте уложимся в комфортную сумму. Можно сократить объём услуги или оставить самое важное. Какой предел для этой услуги?",
      "Let's stay within what you can comfortably spend. We can reduce the scope or keep the essentials. What's your limit for this service?",
      "Ыңгайлуу бюджеттен чыкпайлы. Кызматтын көлөмүн азайтып же эң керектүүсүн калтырса болот. Бул кызматка канча бөлө аласыз?",
      "Qulay byudjetdan chiqmaylik. Xizmat hajmini kamaytirish yoki eng zarurini qoldirish mumkin. Bu xizmatga qancha ajrata olasiz?",
    ) };
  }
  if (/с чего начать|что сначала|where (?:do i |to )start|what (?:should i )?(?:book|do) first|эмнеден башта|nimadan boshlash/i.test(request)) {
    return { text: greeting + L(
      "Начните с двух вещей: комфортного бюджета и списка гостей. Затем выберите дату и площадку, а оставшуюся сумму распределите между тем, что для вас важнее.",
      "Start with a comfortable budget and a guest list. Then choose the date and venue, and divide what's left among the things that matter most to you.",
      "Алгач ыңгайлуу бюджетти жана коноктордун тизмесин тактаңыз. Андан кийин күндү, жайды тандап, калган акчаны маанилүү кызматтарга бөлүңүз.",
      "Avval qulay byudjet va mehmonlar roʻyxatini belgilang. Keyin sana va joyni tanlab, qolgan mablagʻni siz uchun eng muhim xizmatlarga ajrating.",
    ) };
  }
  if (!latestHasInfo && (alreadySearched || !merged.category)) return { text: greeting + (alreadySearched ? phrases.more : phrases.offer) };

  if (!merged.category) {
    return { text: greeting + L(
      "С чего начнём: зал, кортеж, ведущий или фото и видео?",
      "Where shall we start: a hall, motorcade, host, or photo and video?",
      "Эмнеден баштайлы: тойкана, кортеж, алып баруучу же фото-видео?",
      "Nimadan boshlaymiz: toʻyxona, kortej, boshlovchi yoki foto va video?",
    ) };
  }

  const cat = merged.category;
  const catName = L(CAT_NAMES[cat].ru[1], CAT_NAMES[cat].en, localCategory[cat].ky, localCategory[cat].uz);
  if (!date) {
    return { text: greeting + L(
      `На какую дату нужен ${catName}? Проверю, кто свободен.`,
      `What date do you need the ${catName} for? I can check who is free.`,
      `${catName} кайсы күнгө керек? Ким бош экенин карап чыгам.`,
      `${catName} qaysi sanaga kerak? Kim bo‘shligini tekshirib beraman.`,
    ) };
  }

  // Search
  const input: Record<string, unknown> = { category: cat, date };
  if (merged.city) input.city = merged.city;
  if (cat === "halls" && guests) input.guests = guests;
  if (merged.qty) input.qty = merged.qty;
  if (budget) input.budget_max = budget;
  if (merged.query && cat === "cars") input.query = merged.query;

  return {
    text: greeting + L(
      `Посмотрю, кто свободен ${fmtDate(date, locale)}.`,
      `I'll check who is free on ${fmtDate(date, locale)}.`,
      `${fmtDate(date, locale)} күнү ким бош экенин карап чыгам.`,
      `${fmtDate(date, locale)} kuni kim bo‘shligini tekshiraman.`,
    ),
    toolUse: { name: "search_vendors", input },
  };
}

function summariseSearch(r: SearchResult, locale: Locale, ctx: ChatContext): string {
  const L = textFor(locale);
  if (!r.count || !r.vendors[0]) {
    const dates = (r.alternatives ?? []).map((a: AlternativeDate) => fmtDate(a.date, locale)).join(", ");
    if (dates) return L(
      `На эту дату подходящих вариантов нет. Ближайшие свободные даты: ${dates}.`,
      `Nothing suitable is free that day. The nearest available dates are ${dates}.`,
      `Бул күнгө ылайыктуу вариант жок. Эң жакын бош күндөр: ${dates}.`,
      `Bu kunga mos variant topilmadi. Eng yaqin bo‘sh sanalar: ${dates}.`,
    );
    return L(
      "Подходящих вариантов пока нет. Можно проверить другую дату или упростить требования.",
      "I found no suitable options. We can try another date or simplify the requirements.",
      "Ылайыктуу вариант табылган жок. Башка күндү карап же талаптарды жөнөкөйлөтсөк болот.",
      "Mos variant topilmadi. Boshqa sanani ko‘rib chiqish yoki talablarni soddalashtirish mumkin.",
    );
  }
  const { name, offer } = r.vendors[0];
  const lead = offer ? L(
    `Подходит ${name}: свободно ${offer.free} из ${offer.total}.`,
    `${name} looks like a fit: ${offer.free} of ${offer.total} available.`,
    `${name} ылайыктуу көрүнөт: ${offer.total} бирдиктин ${offer.free} бош.`,
    `${name} mos keladi: ${offer.total} tadan ${offer.free} tasi bo‘sh.`,
  ) : L(`Подходит ${name}.`, `${name} looks like a fit.`, `${name} ылайыктуу көрүнөт.`, `${name} mos keladi.`);
  const pricing = offer && !ctx.pricesHidden ? L(
    ` Цена: ${money(offer.price, locale)} за ${offer.unit}.`,
    ` Price: ${money(offer.price, locale)} per ${offer.unit}.`,
    ` Баасы: ${money(offer.price, locale)} (${offer.unit}).`,
    ` Narxi: ${money(offer.price, locale)} (${offer.unit}).`,
  ) : "";
  return lead + pricing + L(
    " Детали и следующий шаг есть в карточке.", " The card shows the details and next step.",
    " Толук маалымат карточкада.", " Batafsil maʼlumot kartochkada.",
  );
}

function stripUndefined<T extends object>(o: T): Partial<T> {
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as Partial<T>;
}

/** Stream a mock turn as protocol events, word by word, like a model would. */
export async function* streamMockTurn(messages: ChatMessage[], ctx: ChatContext): AsyncGenerator<ChatEvent> {
  const turn = mockTurn(messages, ctx);
  await sleep(350);
  const words = turn.text.split(/(\s+)/);
  for (const w of words) {
    if (!w) continue;
    yield { type: "text", text: w };
    await sleep(w.trim() ? 18 + Math.random() * 22 : 0);
  }
  const content: ChatContentBlock[] = [{ type: "text", text: turn.text }];
  if (turn.toolUse) {
    yield { type: "tool", name: turn.toolUse.name };
    content.push({ type: "tool_use", id: toolId(), name: turn.toolUse.name, input: turn.toolUse.input });
  }
  yield { type: "done", content, stop_reason: turn.toolUse ? "tool_use" : "end_turn" };
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
