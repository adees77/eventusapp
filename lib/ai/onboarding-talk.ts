import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { brand } from "@/config/brand";
import { DEFAULT_MODEL } from "./claude-agent";
import { aiProviders, chatCompletions } from "./provider";

/**
 * The client onboarding chat, spoken by a model instead of a script. One call per typed message:
 * it pulls the facts out of the message (any of the four languages, typos, voice text) AND writes
 * the assistant's next words — a human reaction (a greeting back, an answer to a question, a word
 * about what was said) and the next question in its own words. The browser checks the fields again
 * (lib/onboarding/script.ts → sanitizeAiFields) and decides itself which step is next; the model's
 * question is used only when it asks for that same step.
 */

export interface TalkInput {
  /** the step the chat was on, or "story" for the first free-form message */
  step: string;
  text: string;
  today: string;
  locale: "ru" | "en" | "ky" | "uz";
  /** what is already known (labels, not ids) */
  known: Record<string, string>;
  /** steps still missing, in the order the chat asks them */
  missing: string[];
  /** the last lines of the conversation */
  history: { from: "bot" | "user"; text: string }[];
}

export interface TalkOutput {
  fields: unknown;
  say: string;
  next: string | null;
  ask: string;
}

const STEP_MEANING: Record<string, string> = {
  name: "how to address the person (first name)",
  role: "whether they plan a celebration (client) or offer services (vendor)",
  eventType: "what they celebrate",
  date: "when (an exact date or roughly a month)",
  city: "the city or village in Kyrgyzstan",
  guests: "about how many guests",
  budget: "the budget for the whole event in som (or «not decided yet»)",
  priorities: "which services to find first (hall, motorcade, host, photo…) — optional",
};

const SCHEMA = `{
  "fields": {
    "name"?: string,
    "role"?: "client" | "vendor",
    "eventType"?: "wedding" | "toi" | "anniversary" | "corporate" | "birthday" | "other",
    "eventTitle"?: string,          // short title when the event is unusual («проводы в армию», «сүннөт той»)
    "date"?: "YYYY-MM-DD",          // future; a month only → a Saturday in the middle of it
    "city"?: string,                // the city name as the user wrote it, in its normal form («Каракол», «Talas»)
    "guests"?: number,
    "budget"?: number,              // som; 0 = not decided; USD × 87
    "priorities"?: ("halls"|"cars"|"hosts"|"photo"|"decor"|"music"|"cakes"|"beauty"|"attire"|"furniture"|"traditional"|"shows")[]
  },
  "say": string,
  "next": string | null,
  "ask": string
}`;

const LANG = { ru: "Russian", en: "English", ky: "Kyrgyz", uz: "Uzbek (Latin script)" } as const;

function prompt(i: TalkInput) {
  const known = Object.entries(i.known)
    .map(([k, v]) => `- ${k}: ${v}`)
    .join("\n");
  const missing = i.missing.map((s) => `- ${s}: ${STEP_MEANING[s] ?? s}`).join("\n");
  const history = i.history
    .slice(-8)
    .map((h) => `${h.from === "bot" ? "Assistant" : "User"}: ${h.text}`)
    .join("\n");
  return `You are the assistant of ${brand.name}, an event marketplace in Kyrgyzstan (weddings, toi, kyz uzatuu, birthdays, anniversaries, corporate parties). You are getting to know a new user in a short chat so you can pick vendors for their celebration. Talk like a warm, attentive human event manager, not like a form.

Today is ${i.today}. Interface language: ${LANG[i.locale]}.

Already known:
${known || "- nothing yet"}

Still missing, in this order:
${missing || "- nothing"}

Conversation so far:
${history || "(start)"}

The step being asked now: ${i.step === "story" ? "the user's free story about the celebration" : `${i.step} (${STEP_MEANING[i.step] ?? i.step})`}.
The user's new message: """${i.text.slice(0, 800)}"""

Reply with ONLY a JSON object of this shape:
${SCHEMA}

Rules:
- fields: only what the user stated or clearly implied in THIS message. Understand Russian, Kyrgyz, Uzbek (Latin or Cyrillic) and English, mixed languages, slang, typos and voice-input text; numbers may be words («жүз элүү», «bir yarim million»). Never guess. Don't put a greeting or a question into a field.
- say: 1–2 short sentences that react to this message like a person would. If they greeted you, greet them back warmly (by name if known). If they asked something (how the service works, what you can do, advice about the celebration), answer briefly and helpfully. If they shared details, react naturally to them (a kind word about the event, not «noted»). If the message was not an answer, be understanding, never blame them. Don't repeat the details back as a list.
- next: the first step from «still missing» that is still missing after your fields, or null.
- ask: one natural question for «next» in your own words, different from how it was asked before in the conversation; you may add a short example of an answer. Empty if next is null.
- Language: write say and ask in the language the user writes in (Kyrgyz → Kyrgyz, Uzbek → Uzbek in Latin script, Russian → Russian, English → English); if unclear, in the interface language.
- Style: plain text, friendly and simple, no emoji, no markdown, at most one exclamation mark. Never mention JSON, fields or steps.`;
}

function parseJson(s: string): Record<string, unknown> | null {
  const m = s.match(/\{[\s\S]*\}/);
  if (!m) return null;
  try {
    return JSON.parse(m[0]) as Record<string, unknown>;
  } catch {
    return null;
  }
}

function shape(raw: Record<string, unknown> | null): TalkOutput | null {
  if (!raw) return null;
  const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
  const say = str(raw.say, 500);
  const ask = str(raw.ask, 400);
  if (!say && !ask) return null;
  return { fields: raw.fields ?? null, say, next: typeof raw.next === "string" ? raw.next : null, ask };
}

/** null: no model configured (the chat then talks from its script) */
export async function talkOnboarding(input: TalkInput, signal?: AbortSignal): Promise<TalkOutput | null> {
  const content = prompt(input);
  for (const mode of aiProviders()) {
    if (signal?.aborted) return null;
    const timeout = AbortSignal.timeout(5500);
    const requestSignal = signal ? AbortSignal.any([signal, timeout]) : timeout;
    try {
      let raw: string;
      if (mode === "claude") {
        const client = new Anthropic();
        const msg = await client.messages.create(
          { model: process.env.ANTHROPIC_MODEL || DEFAULT_MODEL, max_tokens: 1000, messages: [{ role: "user", content }] },
          { signal: requestSignal, maxRetries: 0 },
        );
        raw = msg.content.map((b) => (b.type === "text" ? b.text : "")).join("");
      } else {
        const res = await chatCompletions(mode, "talk", { response_format: { type: "json_object" }, messages: [{ role: "user", content }] }, requestSignal, false);
        if (!res.ok) continue;
        const data = (await res.json()) as { choices?: { message?: { content?: string } }[] };
        raw = data.choices?.[0]?.message?.content ?? "";
      }
      const out = shape(parseJson(raw));
      if (out) return out;
    } catch (err) {
      console.warn("[onboarding] provider unavailable", mode, err instanceof Error ? err.name : "unknown");
    }
  }
  return null;
}
