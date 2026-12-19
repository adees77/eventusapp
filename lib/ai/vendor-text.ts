import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { brand } from "@/config/brand";
import { DEFAULT_MODEL } from "./claude-agent";
import { aiMode, chatCompletions } from "./provider";

/**
 * «Написать за меня» in the vendor sign-up: the one line under the vendor's name, written by the model
 * from the facts the form already has. Never adds facts. null = no model or it failed (the browser
 * then writes it from a template, lib/ai/vendor-draft.ts).
 */
export interface VendorTextInput {
  locale: "ru" | "en" | "ky" | "uz";
  name: string;
  category?: string;
  city?: string;
  offerTitle?: string;
  /** what the vendor typed into the field: their own words, or a request like «напиши за меня» */
  draft?: string;
}

const LANG = { ru: "Russian", en: "English", ky: "Kyrgyz", uz: "Uzbek (Latin script)" } as const;

function prompt(i: VendorTextInput) {
  return `You write profile texts for vendors on ${brand.name}, an event marketplace in Kyrgyzstan (weddings, toi, birthdays).
Write ONE short line (at most 130 characters) that goes under the vendor's name: what they do and what makes them worth booking, warm and concrete, the way a good copywriter would. Use ONLY these facts; never invent numbers, awards, years or services:
- Name: ${i.name || "—"}
- Category: ${i.category || "—"}
- City: ${i.city || "—"}
- Main service: ${i.offerTitle || "—"}
- What the vendor typed (their own words to polish, or just a request to write it — then ignore it): ${i.draft?.trim() || "—"}
Language: ${LANG[i.locale]}. Plain text only: no quotes, no emoji, no hashtags, no exclamation marks. Reply with the line and nothing else.`;
}

const clean = (s: string) =>
  s
    .trim()
    .replace(/^["«»“”']+|["«»“”']+$/g, "")
    .replace(/\s+/g, " ")
    .slice(0, 160) || null;

export async function writeVendorTagline(input: VendorTextInput, signal?: AbortSignal): Promise<string | null> {
  const mode = aiMode();
  if (mode === "mock") return null;
  const content = prompt(input);
  if (mode === "openai" || mode === "deepseek") {
    const res = await chatCompletions(mode, "talk", { messages: [{ role: "user", content }] }, signal);
    if (!res.ok) throw new Error(`${mode} ${res.status}`);
    const data = (await res.json()) as { choices?: { message?: { content?: string } }[] };
    return clean(data.choices?.[0]?.message?.content ?? "");
  }
  const msg = await new Anthropic().messages.create(
    { model: process.env.ANTHROPIC_MODEL || DEFAULT_MODEL, max_tokens: 300, messages: [{ role: "user", content }] },
    { signal },
  );
  return clean(msg.content.map((b) => (b.type === "text" ? b.text : "")).join(""));
}
