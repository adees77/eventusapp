import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { CITIES } from "@/lib/data/seed/catalog";
import { specFacts } from "@/lib/data/specs";
import type { Locale, VendorSpecs } from "@/lib/data/types";
import type { Database, Json } from "@/lib/supabase/database.types";
import { conversationLanguage } from "./conversation-language";
import { parseSlots } from "./mock-agent";
import { usableKnowledge, usableText } from "./answer-check";
import type { VendorChatRequest } from "./vendor-protocol";

type History = VendorChatRequest["history"];

function localized(value: Json | undefined, locale: Locale): string {
  if (!value || typeof value !== "object" || Array.isArray(value)) return "";
  const text = locale === "en" ? value.en || value.ru : value.ru || value.en;
  return typeof text === "string" ? text : "";
}

/** Read the vendor's facts for this conversation under the client's database permissions. */
export async function readLiveVendorRequest(
  db: SupabaseClient<Database>,
  input: { vendorId: string; clientId: string; clientName: string | null; locale: Locale; history: History },
): Promise<VendorChatRequest | null> {
  const { vendorId, clientId, clientName, history } = input;
  const texts = history.filter(({ from }) => from === "client").map(({ text }) => text);
  const locale = conversationLanguage(texts, input.locale);
  const today = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Bishkek" }).format(new Date());
  const [vendorResult, offersResult, reviewsResult, eventResult] = await Promise.all([
    db.from("vendors").select("name,category,city,tagline,description,rating,reviews_count,orders_base,response_minutes,verified,prepay_percent,specs,custom_directions,ai_knowledge")
      .eq("id", vendorId).maybeSingle(),
    db.from("offers").select("id,title,description,price,unit,total_units,capacity").eq("vendor_id", vendorId).eq("active", true).order("created_at").limit(20),
    db.from("reviews").select("rating,text").eq("vendor_id", vendorId).eq("hidden", false).order("created_at", { ascending: false }).limit(6),
    db.from("events").select("title,date,guests").eq("client_id", clientId).gte("date", today).order("date").limit(1).maybeSingle(),
  ]);
  const vendor = vendorResult.data;
  if (!vendor || offersResult.error) return null;

  const event = eventResult.data;
  const dates = [...new Set([...texts].reverse().map((text) => parseSlots(text, today).date).filter((date): date is string => !!date && date >= today))].slice(0, 2);
  if (!dates.length && event?.date) dates.push(event.date);
  const [category, offers] = await Promise.all([
    db.from("categories").select("name").eq("id", vendor.category).maybeSingle(),
    Promise.all((offersResult.data ?? []).map(async (offer) => {
      const checked = await Promise.all(dates.map((date) => db.rpc("offer_availability", { p_offer: offer.id, p_from: date, p_to: date })));
      return {
        id: offer.id,
        title: localized(offer.title, locale).slice(0, 600),
        description: usableText(localized(offer.description, locale)).slice(0, 1200),
        price: offer.price,
        unit: localized(offer.unit, locale).slice(0, 60),
        totalUnits: offer.total_units,
        capacity: offer.capacity ?? undefined,
        busyDates: [],
        availability: checked.flatMap((result) => result.data?.map(({ date, free }) => ({ date, free })) ?? []),
      };
    })),
  ]);
  const knowledge = Array.isArray(vendor.ai_knowledge) ? vendor.ai_knowledge.flatMap((item) => {
    if (!item || typeof item !== "object" || Array.isArray(item) || typeof item.q !== "string" || typeof item.a !== "string") return [];
    return [{ q: item.q.slice(0, 300), a: item.a.slice(0, 1000) }];
  }) : [];
  return {
    locale, today, history,
    clientName: clientName?.trim().split(/\s+/)[0]?.slice(0, 80),
    event: event ? { title: event.title.slice(0, 120), date: event.date, guests: event.guests || undefined } : undefined,
    vendor: {
      name: vendor.name.slice(0, 120),
      category: localized(category.data?.name, locale) || vendor.category,
      city: localized(CITIES[vendor.city], locale) || vendor.city,
      tagline: usableText(localized(vendor.tagline, locale)).slice(0, 600),
      description: usableText(localized(vendor.description, locale)).slice(0, 2000),
      rating: Number(vendor.rating),
      reviewsCount: vendor.reviews_count,
      ordersDone: vendor.orders_base,
      prepayPercent: vendor.prepay_percent,
      responseMinutes: vendor.response_minutes,
      verified: vendor.verified,
      facts: specFacts(vendor.category, vendor.specs as VendorSpecs, 20, { prices: false }).map((fact) => localized(fact, locale).slice(0, 600)),
      offers,
      reviews: (reviewsResult.data ?? []).map((review) => ({ rating: review.rating, text: localized(review.text, locale).slice(0, 600) })),
      directions: (vendor.custom_directions ?? []).slice(0, 30),
      knowledge: usableKnowledge(knowledge).slice(-80),
    },
  };
}
