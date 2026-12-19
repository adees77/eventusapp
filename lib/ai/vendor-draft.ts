/**
 * Profile texts written FOR a vendor without a model: a tagline and a description put together from
 * what they already said (answers, services, category, city), with voice-input filler taken out.
 * Never adds a fact they did not give. Used by the scripted assistant and the sign-up form's
 * «Написать за меня» when no AI key answers. Pure.
 */
import { isRealAnswer } from "./answer-check";

export interface DraftFacts {
  name: string;
  category?: string;
  city?: string;
  services?: { title: string }[];
  answers?: { q: string; a: string }[];
  /** free text the vendor told about themselves */
  story?: string;
}

const FILLER =
  /(^|[\s,])(ну|короче|вот|типа|значит|в общем|как бы|понятное дело|то есть|собственно|блин|бля\S*|короч|кстати|так сказать)(?=[\s,.!?]|$)[,]?/giu;

/** «Ну короче у меня кортеж свой, да, там 25 машин» → «У меня кортеж свой, 25 машин» */
export function cleanSpeech(text: string): string {
  let t = ` ${text} `
    .replace(FILLER, "$1")
    .replace(/(^|[\s,])да,\s*/giu, "$1")
    .replace(/(^|\s)там\s+(?=\d)/giu, "$1")
    .replace(/\.\.+/g, ".")
    .replace(/\s+([,.!?])/g, "$1")
    .replace(/([,.!?])(?=\p{L})/gu, "$1 ")
    .replace(/,\s*([.!?])/g, "$1")
    .replace(/\s{2,}/g, " ")
    .trim()
    .replace(/^[,.\s]+/, "");
  // every sentence from a capital letter, the text ends with a full stop
  t = t.replace(/(^|[.!?]\s+)(\p{Ll})/gu, (_, a: string, b: string) => a + b.toUpperCase());
  return t && !/[.!?…]$/.test(t) ? `${t}.` : t;
}

const lowerFirst = (s: string) => (s ? s[0].toLowerCase() + s.slice(1) : s);

/** One line under the name: «Кортежи, Бишкек — кортеж из геликов» (city names stay in their own form) */
export function draftTagline(f: DraftFacts): string {
  const what = f.category || f.services?.[0]?.title || f.name;
  const where = f.city ? `, ${f.city}` : "";
  const main = f.services?.[0]?.title;
  const extra = main && main.toLowerCase() !== what.toLowerCase() ? ` — ${lowerFirst(main)}` : "";
  return `${what}${where}${extra}`.slice(0, 120);
}

/** A few sentences from the vendor's own words; null when there is too little to write from */
export function draftDescription(f: DraftFacts): string | null {
  const said = [f.story ?? "", ...(f.answers ?? []).map((x) => x.a)]
    .filter((a) => isRealAnswer(a) && a.trim().split(/\s+/).length >= 4)
    .map(cleanSpeech)
    .filter(Boolean);
  const services = (f.services ?? []).map((s) => s.title).filter(Boolean);
  if (!said.length && !services.length) return null;
  const head = `${f.name}${f.category ? ` — ${lowerFirst(f.category)}` : ""}${f.city ? `, ${f.city}` : ""}.`;
  const offer = services.length ? ` Услуги: ${services.slice(0, 4).map(lowerFirst).join(", ")}.` : "";
  return `${head}${offer} ${said.join(" ")}`.replace(/\s{2,}/g, " ").trim().slice(0, 1400);
}
