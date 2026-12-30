import type { Locale } from "@/lib/data/types";

const accents = /[ʻʼ’‘`]/g;

export const normalizeSpeech = (text: string) => text.normalize("NFKC").toLowerCase().replace(accents, "'").trim();

export function languageClue(text: string): Locale | undefined {
  const t = normalizeSpeech(text);
  if (/[ўқғҳ]|ассалому|салом/.test(t)) return "uz";
  if (/[ңөү]|саламат|кандайсыз|канча|качан|керек|конок|рахмат сиз|салам(?=\W|$)|алып баруучу|^ооба[.!]?$|^жок[.!]?$/.test(t)) return "ky";
  if (/assalom|salom|\b(?:qancha|qachon|kerak|qalaysiz|rahmat|raxmat|mehmon\w*|narx\w*|to'y\w*|ertaga|kecha|arzon\w*)\b|^(?:ha|yo'q)[.!]?$/.test(t)) return "uz";
  if (/привет|здравств|добрый|спасибо|пожалуйста|сколько|нуж[енна]|хочу|стоит|дорого|как дел|ищу|\bда\b|включ[её]|входит|выезжа|подходит/.test(t)) return "ru";
  if (/\b(?:hello|hi|hey|thanks|thank|good morning|how|what|can|need|want|looking|please|price|cost|book|yes|included|includes)\b/.test(t)) return "en";
}

/** Prefer a clear clue in the latest message; numbers and short ambiguous messages inherit the conversation. */
export function conversationLanguage(messages: readonly string[], fallback: Locale): Locale {
  for (let i = messages.length - 1; i >= 0; i--) {
    const clue = languageClue(messages[i]);
    if (clue) return clue;
  }
  return fallback;
}

export const LANGUAGE_NAMES: Record<Locale, string> = {
  ru: "Russian", en: "English", ky: "Kyrgyz", uz: "Uzbek",
};
