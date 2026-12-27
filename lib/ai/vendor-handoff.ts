import { smallTalk } from "@/lib/onboarding/parse";
import type { Locale } from "@/lib/data/types";
import type { VendorChatReply } from "./vendor-protocol";

// The model can sometimes promise a handoff in prose without adding its marker.
const PROMISES: Record<Locale, RegExp> = {
  ru: /(?:уточн(?:ю|им)|переда(?:м|дим|л[аи]?)|переадресу(?:ю|ем)|спрош[уи]м?).{0,60}(?:команд|исполнител|владельц|менеджер)|уточн(?:ю|им).{0,25}и верн(?:усь|ёмся)|передам этот вопрос|(?:вопрос|запрос) уже передан/iu,
  en: /(?:i['’]ll|we['’]ll|i will|we will|i have|we have|i['’]ve|we['’]ve)\s+(?:check with|ask|pass|forward|send|passed|forwarded|sent).{0,75}(?:team|owner|manager)|(?:passed|forwarded|sent).{0,35}(?:question|request).{0,35}team/iu,
  ky: /командага.{0,55}(?:өткөрөм|өткөрөбүз|өткөрдүм|жеткирем|жөнөтөм)|командадан.{0,40}(?:тактайм|тактайбыз|сурайм)/iu,
  uz: /jamoa(?:ga|dan| bilan).{0,55}(?:yetkazaman|yuboraman|yubordim|so[ʻ‘’']rayman|aniqlashtiraman|aniqlayman)|жамоа(?:га|дан| билан).{0,55}(?:етказаман|юбораман|юбордим|сўрайман|аниқлайман)/iu,
};

const COPY = {
  ru: { sent: "Передал вопрос исполнителю. Когда он ответит, уточнение появится здесь.", failed: "Пока не удалось передать вопрос исполнителю. Попробуйте отправить его ещё раз чуть позже." },
  en: { sent: "I sent the question to the vendor. Their answer will appear here.", failed: "I couldn’t send the question to the vendor yet. Please try again in a little while." },
  ky: { sent: "Суроону аткаруучуга жөнөттүм. Жооп ушул чатта чыгат.", failed: "Суроону аткаруучуга жөнөтө алган жокмун. Бир аздан кийин кайра жөнөтүп көрүңүз." },
  uz: { sent: "Savolni ijrochiga yubordim. Javob shu chatda chiqadi.", failed: "Hozircha savolni ijrochiga yubora olmadim. Birozdan keyin qayta yuboring." },
};

const ASK_TO_CHECK = /(?:уточните|спросите|проверьте|подожду|please check|go ahead|ask them|i(?:['’]ll| will) wait|тактап|сурап|күтөм|aniqlab|so[ʻ‘’']rab|kutaman)/iu;

function isSpecificMessage(text: string) {
  const social = smallTalk(text);
  return text.length >= 3 && (social === null || social === "question") && !ASK_TO_CHECK.test(text);
}

export function prepareVendorHandoff(reply: Pick<VendorChatReply, "text" | "questions">, customerMessages: string[], locale: Locale) {
  const promised = Object.values(PROMISES).some((pattern) => pattern.test(reply.text));
  const latest = customerMessages.at(-1)?.trim() ?? "";
  const isShortFollowUp = latest.length <= 64 && !/\d/.test(latest) && ASK_TO_CHECK.test(latest);
  const previous = isShortFollowUp ? customerMessages.slice(0, -1).map((text) => text.trim())
    .filter(isSpecificMessage).slice(-2) : [];
  const fallback = (previous.length ? previous.map((text) => text.slice(0, 140)).join(" · ") : latest).slice(0, 300);
  const questions = reply.questions?.length ? reply.questions : promised && fallback.length >= 3 ? [fallback] : [];
  return {
    questions,
    text: promised && !questions.length ? COPY[locale].failed : reply.text,
    confirmedText: `${reply.text.slice(0, 3800).trimEnd()}\n\n${COPY[locale].sent}`,
    unconfirmedText: promised || questions.length ? COPY[locale].failed : reply.text,
  };
}
