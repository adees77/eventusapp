import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { DEFAULT_MODEL } from "./claude-agent";
import { aiMode, chatCompletions, type AiMode } from "./provider";

/**
 * Turns one free-text onboarding answer into structured fields.
 * Called only when the local parsers gave up. Returns a plain object;
 * the browser validates it again (lib/onboarding/script.ts → sanitizeAiFields).
 */
const SCHEMA = `{
  "name"?: string,                       // person's name
  "role"?: "client" | "vendor",          // planning an event, or providing services
  "eventType"?: "wedding" | "toi" | "anniversary" | "corporate" | "birthday" | "other",
  "eventTitle"?: string,                 // short title if the event is unusual
  "date"?: "YYYY-MM-DD",                 // future date; month only → a Saturday mid-month
  "city"?: string,                       // a city or village of Kyrgyzstan as named («Каракол», "Talas")
  "guests"?: number,
  "budget"?: number,                     // KGS (сом); 0 if undecided; convert USD at 87
  "priorities"?: ("halls"|"cars"|"hosts"|"photo"|"decor"|"music"|"cakes"|"beauty"|"attire"|"furniture"|"traditional"|"shows")[],
  "bizName"?: string,
  "category"?: one of the priorities values,
  "phone"?: string,
  "tagline"?: string,                    // one sentence about the vendor's service (see below)
  "offerTitle"?: string,                 // the vendor's main service, short («Свадебная фотосъёмка»)
  "offerPrice"?: number                  // its price in som for the whole event, if named
}`;

function prompt(step: string, text: string, today: string) {
  return [
    "You extract data from a user's reply in the onboarding chat of EVENTUS AI, an event marketplace in Kyrgyzstan.",
    `Today is ${today}. The assistant just asked about: "${step}".`,
    "Reply with ONLY a JSON object matching this shape; include only fields the user actually stated or clearly implied, never guess:",
    SCHEMA,
    "The reply may be in Russian, Kyrgyz, Uzbek (Latin or Cyrillic) or English, mixed, with typos or from voice input. Numbers may be words.",
    "Texts a client will read (bizName, tagline, offerTitle) are written for the vendor, not copied: fix spelling and grammar, drop filler words and voice-input noise, keep their meaning and facts, never invent anything. The tagline is one clear, appealing sentence (up to 140 characters) in the language the vendor wrote in, e.g. «Снимаю свадьбы и тои в Оше живо и без постановки». Capitalise names properly.",
    `User reply: """${text.slice(0, 600)}"""`,
  ].join("\n");
}

function parseJson(s: string): unknown {
  const m = s.match(/\{[\s\S]*\}/);
  if (!m) return null;
  try {
    return JSON.parse(m[0]);
  } catch {
    return null;
  }
}

export type ExtractMode = AiMode;

export async function extractOnboardingFields(step: string, text: string, today: string, signal?: AbortSignal) {
  const mode = aiMode();
  if (mode === "mock") return { mode, fields: null };

  if (mode === "openai" || mode === "deepseek") {
    const res = await chatCompletions(
      mode,
      "extract",
      { response_format: { type: "json_object" }, messages: [{ role: "user", content: prompt(step, text, today) }] },
      signal,
    );
    if (!res.ok) throw new Error(`${mode} ${res.status}`);
    const data = (await res.json()) as { choices?: { message?: { content?: string } }[] };
    return { mode, fields: parseJson(data.choices?.[0]?.message?.content ?? "") };
  }

  const client = new Anthropic();
  const msg = await client.messages.create(
    {
      model: process.env.ANTHROPIC_MODEL || DEFAULT_MODEL,
      max_tokens: 300,
      messages: [{ role: "user", content: prompt(step, text, today) }],
    },
    { signal },
  );
  const out = msg.content.map((b) => (b.type === "text" ? b.text : "")).join("");
  return { mode, fields: parseJson(out) };
}
