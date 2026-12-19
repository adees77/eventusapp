"use client";

/**
 * Runs the vendor assistant's tools in the browser through the ordinary actions (rules, server sync and
 * all). Photos sent into the chat live only in this tab until a post is published from them.
 */
import { addVendorDirection, createPost, saveVendorKnowledge, updateVendor, upsertOffer } from "@/lib/data/actions";
import type { Actor } from "@/lib/data/policies";
import { getDB } from "@/lib/data/store";
import { vendorOfOwner } from "@/lib/data/queries";
import { specFacts } from "@/lib/data/specs";
import { CITY_NAMES } from "@/lib/data/cities";
import type { ContentLocale } from "@/lib/data/types";
import { vendorSelfInputSchemas, type VendorSelfTool } from "./vendor-self";
import { isRealAnswer, usableKnowledge, usableText } from "./answer-check";

export interface ChatPhotos {
  /** data URLs in the order they were sent (1-based numbers in the chat) */
  list: string[];
  /** numbers already published */
  posted: Set<number>;
}

type Result = Record<string, unknown> | { error: string };

/** What the model hears when it tries to save the vendor's request («напиши за меня») as their answer */
const NOT_AN_ANSWER =
  "not saved: this text is the vendor asking YOU to write it (or saying they don't know), not a fact. Write a good text yourself from the profile, the services and the saved answers (never invent facts), show it to the vendor, and save it once they agree — or right away if they asked you to just write it. If facts are missing, ask for them in one short question.";

export async function executeVendorTool(name: string, input: unknown, actor: Actor, locale: ContentLocale, photos: ChatPhotos): Promise<Result> {
  const schema = vendorSelfInputSchemas[name as VendorSelfTool];
  if (!schema) return { error: `unknown tool ${name}` };
  const parsed = schema.safeParse(input ?? {});
  if (!parsed.success) return { error: parsed.error.issues.map((i) => i.message).join("; ") };
  const db = getDB();
  const v = vendorOfOwner(db, actor.id);
  if (!v) return { error: "no vendor profile" };
  const pick = (x?: { ru: string; en: string }) => (x ? x[locale] || x.ru : "");
  try {
    switch (name as VendorSelfTool) {
      case "get_my_profile": {
        const offers = db.offers.filter((o) => o.vendorId === v.id && o.active);
        const posts = db.posts.filter((p) => p.vendorId === v.id).length;
        // a «напиши за меня» saved by an older version is no answer: the question counts as open again
        const answered = usableKnowledge(v.aiKnowledge);
        const pending = (v.aiKnowledge ?? []).filter((k) => !k.a.trim() || !isRealAnswer(k.a)).map((k) => k.q);
        const missing: string[] = [];
        if (usableText(pick(v.description)).length < 60) missing.push("description");
        if (!usableText(pick(v.tagline))) missing.push("tagline");
        if (!offers.length) missing.push("services with prices");
        if (posts < 3) missing.push("posts with own photos");
        if (!v.yearsOnMarket) missing.push("years on the market");
        if (answered.length < 5) missing.push("answers to typical client questions");
        return {
          name: v.name,
          category: pick(db.categories.find((c) => c.id === v.category)?.name),
          extra_categories: (v.extraCategories ?? []).map((c) => pick(db.categories.find((x) => x.id === c)?.name)),
          own_directions: v.customDirections ?? [],
          city: pick(CITY_NAMES[v.city]) || v.city,
          tagline: usableText(pick(v.tagline)),
          description: usableText(pick(v.description)),
          years_on_market: v.yearsOnMarket,
          verified: v.verified,
          facts: specFacts(v.category, v.specs, 20).map(pick),
          services: offers.map((o) => ({ id: o.id, title: pick(o.title), price: o.price, unit: pick(o.unit) })),
          posts,
          photos_in_chat: photos.list.length,
          saved_answers: answered.map((k) => ({ q: k.q, a: k.a })),
          pending_client_questions: pending,
          missing,
        };
      }
      case "save_answer": {
        const a = parsed.data as { question: string; answer: string };
        if (!isRealAnswer(a.answer)) return { error: NOT_AN_ANSWER };
        await saveVendorKnowledge(v.id, a.question, a.answer);
        const left = (getDB().vendors.find((x) => x.id === v.id)?.aiKnowledge ?? []).filter((k) => !k.a.trim()).map((k) => k.q);
        return { saved: true, pending: left };
      }
      case "add_direction": {
        const r = await addVendorDirection(v.id, (parsed.data as { name: string }).name);
        return r;
      }
      case "update_profile": {
        const a = parsed.data as { tagline?: string; description?: string; years_on_market?: number; response_minutes?: number };
        if ((a.tagline && !isRealAnswer(a.tagline)) || (a.description && !isRealAnswer(a.description))) return { error: NOT_AN_ANSWER };
        await updateVendor(v.id, {
          ...(a.tagline && { tagline: { ...v.tagline, [locale]: a.tagline } }),
          ...(a.description && { description: { ...v.description, [locale]: a.description } }),
          ...(a.years_on_market !== undefined && { yearsOnMarket: a.years_on_market }),
          ...(a.response_minutes !== undefined && { responseMinutes: a.response_minutes }),
        });
        return { updated: true };
      }
      case "add_service": {
        const a = parsed.data as { title: string; price: number; unit: string; description?: string; total_units?: number };
        const id = await upsertOffer({
          vendorId: v.id,
          title: { ru: a.title, en: a.title },
          description: { ru: a.description ?? "", en: a.description ?? "" },
          price: a.price,
          unit: { ru: a.unit, en: a.unit },
          totalUnits: a.total_units ?? 1,
          photos: [],
          active: true,
        });
        return { added: a.title, id };
      }
      case "create_post": {
        const a = parsed.data as { caption: string; photos?: number[]; offer_id?: string };
        const nums = (a.photos?.length ? a.photos : photos.list.map((_, i) => i + 1).filter((n) => !photos.posted.has(n))).filter(
          (n) => n >= 1 && n <= photos.list.length,
        );
        if (!nums.length) return { error: "no photos attached: ask the vendor to send photos with the paperclip button" };
        const offerId = a.offer_id && db.offers.some((o) => o.id === a.offer_id && o.vendorId === v.id) ? a.offer_id : undefined;
        await createPost({ vendorId: v.id, photos: nums.map((n) => photos.list[n - 1]), caption: a.caption, offerId });
        nums.forEach((n) => photos.posted.add(n));
        return { posted: nums.length };
      }
    }
  } catch (e) {
    return { error: e instanceof Error ? e.message : "failed" };
  }
}
