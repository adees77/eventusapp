/**
 * Telling a real answer from a request to the assistant. A vendor who writes «можешь сам написать за
 * меня» or «не знаю, придумай что-нибудь» is asking the assistant to do the work, not giving a fact:
 * such text is never saved into the profile or the knowledge base, never shown to clients, and the
 * assistant writes the text itself instead. Pure (used on the server and in the browser).
 */

import { smallTalk } from "@/lib/onboarding/parse";

const lower = (s: string) => s.toLowerCase().replace(/ё/g, "е").replace(/\s+/g, " ").trim();

/** «напиши/напсать/запиши за меня», «сам придумай», «write it for me», «жазып бер», «yozib ber» */
const REQUEST =
  /(за меня|вместо меня|сам(а|и)? (на|за)?п[иа]?[сш]|сам(а|и)? (придумай|придумайте|сочини|составь|сделай|опиши|заполни|реши)|(можешь|можете|сможешь|сможете|мог бы|могла бы) (сам|сама|сами|ты|вы)?\s*(на|за|пере|до)?п[иа]?[сш]|(на|за)?пиши(те)? (сам|сама|сами|за|что|как|красиво|нормально|лучше|описание|текст|про)|придумай(те)?( что|-то|$| сам)|сочини|составь(те)? (сам|описание|текст)|проанализируй|напиши( |$)|напишите( |$)|напсать|написать за|write (it |this )?(for me|yourself)|you write|make (it|one) up|come up with|(өзүң|өзүңүз) жаз|жазып бер|жазып койчу|o'?zing yoz|o'?zingiz yoz|yozib ber|yozib qo'y)/;

/** Not an answer at all: «не знаю», «хз», «без понятия», a bare shrug */
const NO_ANSWER = /^(не знаю|незнаю|хз|без понятия|понятия не имею|бля\S* не знаю|ну не знаю|билбейм|bilmayman|bilmadim|don'?t know|no idea|idk|не помню)([ ,.!]|$)/;

export function isRequestToAssistant(text: string): boolean {
  const t = lower(text);
  if (!t) return false;
  return REQUEST.test(t);
}

/** Text that may be saved or shown as the vendor's own fact */
export function isRealAnswer(text: string): boolean {
  const t = lower(text);
  if (t.length < 2) return false;
  const intent = smallTalk(t);
  if (intent === "hello" || intent === "thanks" || isRequestToAssistant(t) || NO_ANSWER.test(t)) return false;
  // a question back to the assistant is not an answer
  if (/\?\s*$/.test(t) && t.split(" ").length <= 12) return false;
  return true;
}

/** The answers clients may hear: only real ones */
export const usableKnowledge = <T extends { a: string }>(xs: T[] | undefined): T[] => (xs ?? []).filter((k) => k.a.trim() && isRealAnswer(k.a));

/** A profile text that is really a request to the assistant is treated as empty */
export const usableText = (s: string | undefined) => (s && isRealAnswer(s) ? s : "");
