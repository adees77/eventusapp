"use client";

import { ArrowLeft, Check, ImagePlus, MessageCircle } from "lucide-react";
import { format } from "date-fns";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Logo, LogoMark } from "@/components/brand/logo";
import { CategoryIcon } from "@/components/category-icon";
import { Field, inputClass, textareaClass } from "@/components/panel";
import { Button } from "@/components/ui/button";
import { Monogram } from "@/components/vendor/badges";
import { Composer } from "@/components/chat/composer";
import { useChatStore } from "@/lib/ai/chat-store";
import { signUpVendor } from "@/lib/data/actions";
import { CITIES } from "@/lib/data/seed/catalog";
import { CityList } from "@/components/city-picker";
import { isRequestToAssistant } from "@/lib/ai/answer-check";
import { cleanSpeech, draftTagline } from "@/lib/ai/vendor-draft";
import { useCategories } from "@/lib/data/views/catalog";
import { useUser } from "@/lib/data/views/users";
import { useOwnVendor } from "@/lib/data/views/vendor";
import { specFacts } from "@/lib/data/specs";
import type { CategoryId, VendorSpecs } from "@/lib/data/types";
import { unitText, type UnitValue } from "@/components/vendor-panel/unit-picker";
import { useI18n, type MessageKey } from "@/lib/i18n";
import { useOnboardingDraft } from "@/lib/onboarding/draft";
import { type Answers, parseStory, sanitizeAiFields } from "@/lib/onboarding/script";
import { useActor, useSession } from "@/lib/session";
import { readPhoto } from "@/lib/photos";
import { cn } from "@/lib/utils";
import { routes } from "@/lib/routes";

// The business details are required; services and photos can be added from the cabinet later.
const STEPS = ["business", "offer", "photos"] as const;
type Step = (typeof STEPS)[number];
const MAX_PHOTOS = 6;

/**
 * Vendor sign-up: a short form (business → first service → photos) with a live preview of the post
 * clients will see in the feed. The vendor can also just tell about the business (voice or text) and the
 * assistant fills the fields in, to be checked and corrected. Then the vendor's own assistant goes on
 * with what clients usually ask, so it can answer them for the vendor.
 */
export default function VendorSetupPage() {
  const { t, l, money, locale } = useI18n();
  const router = useRouter();
  const actor = useActor();
  const user = useUser(actor.id);
  const categories = useCategories();
  const hasVendor = !!useOwnVendor();
  const onboarded = user ? !user.needsOnboarding : false;
  // what the user already told the assistant on the first screen, if anything
  const prefill = useOnboardingDraft((s) => s.drafts[actor.id]?.answers);
  const clearDraft = useOnboardingDraft((s) => s.clear);

  const [step, setStep] = useState<Step>("business");
  const [bizName, setBizName] = useState(prefill?.bizName ?? "");
  const [category, setCategory] = useState<CategoryId | null>(prefill?.category ?? null);
  const [city, setCity] = useState(prefill?.city ?? user?.city ?? "bishkek");
  // null until typed: the account may load after the first render, so its phone is read on every render
  const [typedPhone, setPhone] = useState<string | null>(null);
  const phone = typedPhone ?? prefill?.phone ?? user?.phone ?? "";
  const [tagline, setTagline] = useState(prefill?.tagline ?? "");
  const [offerTitle, setOfferTitle] = useState(prefill?.offerTitle ?? "");
  const [price, setPrice] = useState(prefill?.offerPrice ? String(prefill.offerPrice) : "");
  const [uploads, setUploads] = useState<string[]>([]);
  const [picked, setPicked] = useState<string[] | null>(null);
  const [busy, setBusy] = useState(false);
  const finishing = useRef(false);
  const [specs] = useState<VendorSpecs>({});
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    // an onboarded vendor has nothing to fill in here; an interrupted sign-up stays and finishes below
    if (hasVendor && onboarded && !busy) router.replace(actor.role === "vendor" ? routes.vendorHome : routes.dashboard);
  }, [actor.role, hasVendor, onboarded, busy, router]);

  // only the vendor's own photos: no stock pictures stand in for their work
  const library = uploads;
  const photos = picked ?? uploads;

  const priceNum = Number(price.replace(/\s/g, ""));
  // what the price is for: the category's usual period until the vendor picks another
  // a price at sign-up is always for the whole event; other terms are agreed in the chat
  const unitOf: UnitValue = { per: "event", qty: 1, text: "" };
  const businessReady = bizName.trim().length >= 2 && !!category && !!city;
  const hasOffer = offerTitle.trim().length >= 2 && Number.isInteger(priceNum) && priceNum > 0 && priceNum <= 2_147_483_647;
  const offerStarted = !!(offerTitle.trim() || price.trim());
  const categoryLabel = (id: CategoryId) => {
    const name = categories.find((c) => c.id === id)?.name;
    const key = `signup.categories.${id}` as MessageKey;
    const translated = t(key);
    return name?.[locale] || (translated === key ? l(name) : translated);
  };
  const traditional = categories.find((c) => c.id === "traditional");
  const idx = STEPS.indexOf(step);

  function togglePhoto(src: string) {
    const cur = picked ?? photos;
    if (cur.includes(src)) setPicked(cur.filter((x) => x !== src));
    else if (cur.length >= MAX_PHOTOS) toast(t("vsetup.photosMax", { n: MAX_PHOTOS }));
    else setPicked([...cur, src]);
  }

  async function onFiles(files: FileList | null) {
    if (!files?.length) return;
    try {
      const read = await Promise.all([...files].slice(0, MAX_PHOTOS).map((f) => readPhoto(f)));
      setUploads((u) => [...read, ...u]);
      setPicked((p) => [...read, ...(p ?? photos)].slice(0, MAX_PHOTOS));
    } catch {
      toast.error(t("vsetup.photoError"));
    }
  }

  function next() {
    if (!businessReady || (step === "offer" && offerStarted && !hasOffer)) return;
    if (idx < STEPS.length - 1) return setStep(STEPS[idx + 1]);
    void finish();
  }

  async function finish(selectedPhotos = photos) {
    if (finishing.current || !businessReady || !category) return;
    finishing.current = true;
    setBusy(true);
    try {
      // one atomic write; it also finishes an earlier interrupted attempt by reusing its vendor
      await signUpVendor({
        ownerName: user?.name ?? bizName,
        name: bizName,
        category,
        city,
        phone: phone.trim() || undefined,
        tagline: isRequestToAssistant(tagline) ? "" : tagline,
        specs,
        photos: selectedPhotos,
        offer: hasOffer ? { title: offerTitle, price: priceNum, unit: unitText(unitOf) } : undefined,
      });
      useSession.getState().setRole("vendor", actor.id);
      clearDraft(actor.id);
      // Keep an introduction ready for when the vendor opens the assistant.
      useChatStore.getState().importThread(actor.id, t("onboarding.vendorThread"), [{ role: "assistant", content: t("onboarding.vendorHandoff") }], "vendor");
      toast.success(t("onboarding.doneVendor"));
      router.replace(routes.vendorHome);
    } catch (err) {
      console.error("[vendor-setup] finish failed", err);
      toast.error(t("common.error"));
      finishing.current = false;
      setBusy(false);
    }
  }

  const catName = category ? categoryLabel(category) : t("vsetup.previewCategory");

  /** «Написать за меня»: the model writes the line from the form's facts (or polishes the vendor's own words); a template without it */
  const [writing, setWriting] = useState(false);
  async function writeTagline() {
    if (writing) return;
    setWriting(true);
    const facts = {
      name: bizName.trim(),
      category: category ? categoryLabel(category) : undefined,
      city: l(CITIES[city]) || undefined,
      offerTitle: offerTitle.trim() || undefined,
    };
    let text: string | null = null;
    try {
      const res = await fetch("/api/vendor-text", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ locale, ...facts, draft: tagline.trim() || undefined }),
      });
      if (res.ok) text = ((await res.json()) as { text?: string | null }).text ?? null;
    } catch {
      /* offline: the template below */
    }
    const own = tagline.trim() && !isRequestToAssistant(tagline) ? cleanSpeech(tagline) : "";
    setTagline((text || own || draftTagline({ ...facts, services: facts.offerTitle ? [{ title: facts.offerTitle }] : [] })).slice(0, 160));
    setWriting(false);
  }

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="sticky top-0 z-20 bg-background/90 backdrop-blur">
        <div className="mx-auto flex h-14 w-full max-w-6xl items-center gap-3 px-4">
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              if (idx > 0) return setStep(STEPS[idx - 1]);
              router.push(onboarded ? routes.dashboard : routes.onboarding);
            }}
            aria-label={t("onboarding.back")}
            className="-ml-2 flex size-9 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          >
            <ArrowLeft className="size-[18px]" strokeWidth={1.5} />
          </button>
          <Logo className="mx-auto" />
          <span className="w-9 text-right text-xs text-muted-foreground tabular-nums">
            {idx + 1}/{STEPS.length}
          </span>
        </div>
        <div className="h-px bg-border">
          <div className="h-px bg-primary transition-[width] duration-500 ease-out" style={{ width: `${((idx + 1) / STEPS.length) * 100}%` }} />
        </div>
      </header>

      <div className="mx-auto grid w-full max-w-6xl flex-1 gap-10 px-4 py-8 md:py-12 lg:grid-cols-[minmax(0,1fr)_340px]">
        <main className="flex max-w-xl flex-col">
          <p className="text-sm text-muted-foreground">{t("vsetup.kicker")}</p>
          <h1 className="mt-2 font-heading tracking-[-0.025em] text-[32px] leading-tight md:text-5xl">{t(`vsetup.${step}.title` as MessageKey)}</h1>
          <p className="mt-3 text-md leading-relaxed text-text-secondary">{step === "offer" ? t("signup.offerHint") : t(`vsetup.${step}.hint` as MessageKey)}</p>

          <ol className="mt-6 flex gap-4 text-sm" aria-label={t("vsetup.kicker")}>
            {STEPS.map((s, k) => (
              <li key={s}>
                <button
                  type="button"
                  disabled={busy || (k > idx && (!businessReady || (k === 2 && offerStarted && !hasOffer)))}
                  onClick={() => setStep(s)}
                  className={cn(
                    "flex items-center gap-2 transition-colors disabled:cursor-default",
                    s === step ? "text-foreground" : "text-muted-foreground hover:text-foreground disabled:hover:text-muted-foreground",
                  )}
                >
                  <span
                    className={cn(
                      "flex size-5 items-center justify-center rounded-full border text-[11px] tabular-nums",
                      k < idx ? "border-primary bg-primary text-primary-foreground" : s === step ? "border-foreground" : "border-border",
                    )}
                  >
                    {k < idx ? <Check className="size-3" strokeWidth={3} /> : k + 1}
                  </span>
                  <span className="max-sm:hidden">{t(`vsetup.${s}.short` as MessageKey)}</span>
                </button>
              </li>
            ))}
          </ol>

          <form
            className="mt-8 flex flex-col gap-6"
            onSubmit={(e) => {
              e.preventDefault();
              next();
            }}
          >
            {step === "business" && (
              <>
                <TellAbout
                  onFill={(a) => {
                    if (a.bizName) setBizName(a.bizName);
                    if (a.category && categories.some((c) => c.id === a.category)) {
                      setCategory(a.category);
                    }
                    if (a.city && CITIES[a.city]) setCity(a.city);
                    if (a.phone) setPhone(a.phone);
                    if (a.tagline) setTagline(a.tagline);
                    if (a.offerTitle) setOfferTitle(a.offerTitle);
                    if (a.offerPrice) setPrice(String(a.offerPrice));
                  }}
                />
                <Field label={t("vsetup.bizName")}>
                  <input
                    value={bizName}
                    onChange={(e) => setBizName(e.target.value)}
                    maxLength={80}
                    placeholder={t("vsetup.bizNamePlaceholder")}
                    className={inputClass}
                  />
                </Field>
                <fieldset className="flex flex-col gap-1.5">
                  <legend className="mb-1.5 text-sm text-text-secondary">{t("vsetup.category")}</legend>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                    {categories.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        aria-pressed={category === c.id}
                        onClick={() => {
                          setCategory(c.id);
                          setPicked(null);
                        }}
                        className={cn(
                          "flex min-h-11 items-center gap-2 rounded-2xl px-3 py-2 text-left text-sm transition-colors",
                          category === c.id ? "bg-ink text-white" : "bg-foreground/[0.045] hover:bg-foreground/[0.08]",
                        )}
                      >
                        <CategoryIcon id={c.id} className={cn("size-4 shrink-0", category === c.id ? "text-sun" : "text-primary")} />
                        <span className="leading-tight">{categoryLabel(c.id)}</span>
                      </button>
                    ))}
                  </div>
                  {traditional && (
                    <div className="mt-2 rounded-xl bg-cream px-3 py-2.5 text-sm text-text-secondary">
                      <p>{t("signup.categoryHint", { category: categoryLabel(traditional.id) })}</p>
                      {category !== traditional.id && (
                        <button type="button" onClick={() => setCategory(traditional.id)} className="mt-1 min-h-8 text-start font-medium text-foreground underline underline-offset-4">
                          {t("signup.pickCategory", { category: categoryLabel(traditional.id) })}
                        </button>
                      )}
                    </div>
                  )}
                </fieldset>
                <div className="grid gap-6">
                  <fieldset className="flex flex-col gap-1.5">
                    <legend className="mb-1.5 text-sm text-text-secondary">{t("vsetup.city")}</legend>
                    <CityList value={city} onChange={setCity} />
                  </fieldset>
                  <Field label={t("vsetup.phone")} hint={t("vsetup.phoneHint")}>
                    <input
                      value={phone ?? ""}
                      onChange={(e) => setPhone(e.target.value)}
                      inputMode="tel"
                      maxLength={30}
                      placeholder="+996 700 000 000"
                      className={inputClass}
                    />
                  </Field>
                </div>
              </>
            )}

            {step === "offer" && (
              <>
                <Field
                  label={t("signup.optionalDescription")}
                  hint={isRequestToAssistant(tagline) ? t("vsetup.taglineIsRequest") : t("vsetup.taglineHint", { n: 160 - tagline.length })}
                >
                  <textarea
                    value={tagline}
                    onChange={(e) => setTagline(e.target.value)}
                    rows={3}
                    maxLength={160}
                    placeholder={t("vsetup.taglinePlaceholder")}
                    className={textareaClass}
                  />
                  <button
                    type="button"
                    onClick={() => void writeTagline()}
                    disabled={writing || !bizName.trim()}
                    className="mt-2 inline-flex h-9 w-fit items-center gap-2 rounded-full bg-ink px-4 text-sm text-white transition-opacity disabled:opacity-50"
                  >
                    <LogoMark className="h-2.5 w-auto text-white" />
                    {writing ? t("vsetup.writing") : tagline.trim() && !isRequestToAssistant(tagline) ? t("vsetup.polish") : t("vsetup.writeForMe")}
                  </button>
                </Field>
                <Field label={t("vsetup.offerTitle")}>
                  <input
                    value={offerTitle}
                    onChange={(e) => setOfferTitle(e.target.value)}
                    maxLength={80}
                    placeholder={t("vsetup.offerTitlePlaceholder")}
                    className={inputClass}
                  />
                </Field>
                <div className="grid gap-3 sm:grid-cols-[220px_minmax(0,1fr)] sm:items-end">
                  <Field label={t("vsetup.pricePerEvent")}>
                    <span className="relative flex items-center">
                      <input
                        value={price}
                        onChange={(e) => setPrice(e.target.value.replace(/[^\d\s]/g, ""))}
                        inputMode="numeric"
                        placeholder="25 000"
                        className={cn(inputClass, "pr-10 tabular-nums")}
                      />
                      <span className="pointer-events-none absolute right-3 text-xs text-muted-foreground">{t("specs.som")}</span>
                    </span>
                  </Field>
                  <p className="pb-3 text-xs leading-relaxed text-muted-foreground">{t("vsetup.pricePerEventHint")}</p>
                </div>
              </>
            )}

            {step === "photos" && (
              <div className="flex flex-col gap-3">
                <div className="flex items-baseline justify-between text-sm">
                  <span className="text-text-secondary">{t("vsetup.photosPicked", { n: photos.length, max: MAX_PHOTOS })}</span>
                  <span className="text-xs text-muted-foreground">{t("vsetup.photosCover")}</span>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => fileRef.current?.click()}
                    className="flex aspect-[4/5] flex-col items-center justify-center gap-2 rounded-2xl bg-foreground/[0.045] text-sm text-text-secondary transition-colors hover:bg-foreground/[0.08] hover:text-primary"
                  >
                    <ImagePlus className="size-5" strokeWidth={1.5} />
                    {t("vsetup.upload")}
                  </button>
                  {library.map((src) => {
                    const n = photos.indexOf(src);
                    return (
                      <button
                        key={src}
                        type="button"
                        aria-pressed={n >= 0}
                        onClick={() => togglePhoto(src)}
                        className={cn(
                          "relative aspect-[4/5] overflow-hidden rounded-lg bg-muted outline-offset-2",
                          n >= 0 && "outline-2 outline-primary",
                        )}
                      >
                        <Image src={src} alt="" fill sizes="180px" className="object-cover" />
                        <span
                          className={cn(
                            "absolute top-1.5 right-1.5 flex size-6 items-center justify-center rounded-full border text-xs tabular-nums",
                            n >= 0 ? "border-primary bg-primary text-primary-foreground" : "border-white/80 bg-black/20",
                          )}
                        >
                          {n >= 0 ? n + 1 : ""}
                        </span>
                      </button>
                    );
                  })}
                </div>
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/*"
                  multiple
                  className="hidden"
                  onChange={(e) => {
                    void onFiles(e.target.files);
                    e.target.value = "";
                  }}
                />
                <p className="text-xs text-muted-foreground">{t("signup.photosHint")}</p>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-x-3 gap-y-2 pt-2">
              <Button type="submit" variant="sun" className="h-11 px-6" disabled={!businessReady || (step === "offer" && offerStarted && !hasOffer) || busy} pending={busy}>
                {step === "offer" && !offerStarted ? t("signup.skipOffer") : t(idx < STEPS.length - 1 ? "vsetup.next" : "vsetup.finish")}
              </Button>
              {step === "offer" && offerStarted && (
                <Button type="button" variant="ghost" disabled={busy} onClick={() => {
                  setOfferTitle("");
                  setPrice("");
                  setStep("photos");
                }}>
                  {t("signup.skipOffer")}
                </Button>
              )}
              {step === "photos" && photos.length > 0 && (
                <Button type="button" variant="ghost" disabled={busy} onClick={() => void finish([])}>
                  {t("signup.skipPhotos")}
                </Button>
              )}
              {step === "offer" && offerStarted && !hasOffer && (
                <p className="w-full text-xs text-muted-foreground">{t("signup.offerIncomplete")}</p>
              )}
            </div>
          </form>
        </main>

        {/* live preview: the first post as clients will see it in the feed */}
        <aside className="max-lg:hidden">
          <div className="sticky top-24">
            <p className="mb-3 text-sm text-muted-foreground">{t("vsetup.preview")}</p>
            <div className="relative aspect-[9/16] overflow-hidden rounded-2xl bg-neutral-900 text-white">
              {photos[0] ? (
                <Image src={photos[0]} alt="" fill sizes="340px" className="object-cover" />
              ) : (
                <span className="absolute inset-x-0 top-[38%] flex flex-col items-center gap-2 px-8 text-center text-xs text-white/50">
                  <ImagePlus className="size-6" strokeWidth={1.25} />
                  {t("vsetup.previewEmpty")}
                </span>
              )}
              <div className="absolute inset-x-0 bottom-0 h-3/5 bg-gradient-to-t from-black/80 via-black/35 to-transparent" />
              <div className="absolute inset-x-0 bottom-0 flex flex-col gap-2.5 p-3.5">
                <div className="flex items-center gap-2">
                  <Monogram name={bizName || "E"} className="size-8 rounded-full text-[11px] ring-2 ring-white/80" />
                  <span className="truncate text-sm font-medium">{bizName || t("vsetup.previewName")}</span>
                </div>
                <p className="line-clamp-2 text-xs leading-relaxed text-white/90">{tagline || t("vsetup.previewTagline")}</p>
                <p className="text-[11px] text-white/65">
                  {[catName, l(CITIES[city]), ...(category ? specFacts(category, specs, 2).map((f) => l(f)) : [])].join(" · ")}
                </p>
                <div className="flex items-center gap-2 rounded-lg bg-white/12 p-1 pl-2.5 backdrop-blur-md">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[11px] text-white/75">{offerTitle || t("vsetup.previewOffer")}</span>
                    <span className="block text-xs font-medium tabular-nums">
                      {t("feed.fromPrice", { amount: money(priceNum || 0) })} {l(unitText(unitOf)) && `/ ${l(unitText(unitOf))}`}
                    </span>
                  </span>
                  <MessageCircle className="size-4 shrink-0" strokeWidth={1.75} />
                  <span className="h-7 shrink-0 rounded-md bg-white px-2.5 text-xs leading-7 font-medium text-neutral-900">{t("feed.book")}</span>
                </div>
              </div>
            </div>
            <p className="mt-3 text-xs leading-relaxed text-muted-foreground">{t("vsetup.previewHint")}</p>
          </div>
        </aside>
      </div>
    </div>
  );
}


/**
 * «Tell about your business»: voice or text, the assistant puts what it understood into the form below.
 * Nothing is saved here: the vendor sees the filled fields and corrects them. Without the model the local
 * parser still picks up the category, city, phone and price.
 */
function TellAbout({ onFill }: { onFill: (a: Partial<Answers>) => void }) {
  const { t, l } = useI18n();
  const categories = useCategories();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [filled, setFilled] = useState<string[] | null>(null);

  async function submit(raw: string) {
    const story = raw.trim();
    if (!story || busy) return;
    setBusy(true);
    const local = parseStory(story, new Date(), "vendor");
    let ai: Partial<Answers> = {};
    try {
      const res = await fetch("/api/onboarding", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ step: "story", text: story, today: format(new Date(), "yyyy-MM-dd") }),
      });
      if (res.ok) ai = sanitizeAiFields((await res.json()).fields);
    } catch {
      /* offline: what the local parser found is enough to start */
    }
    const a: Partial<Answers> = { ...ai, ...Object.fromEntries(Object.entries(local).filter(([, v]) => v !== undefined && v !== null)) };
    onFill(a);
    const names = [
      a.bizName,
      a.category && l(categories.find((c) => c.id === a.category)?.name),
      a.city && l(CITIES[a.city]),
      a.phone,
      a.offerTitle,
    ].filter(Boolean) as string[];
    setFilled(names);
    setText("");
    setBusy(false);
  }

  return (
    <section className="rounded-3xl bg-cream p-4">
      <p className="text-sm font-medium">{t("vsetup.tellTitle")}</p>
      <p className="mt-1 text-sm text-text-secondary">{t("vsetup.tellHint")}</p>
      <div className="mt-3">
        <Composer value={text} onChange={setText} onSubmit={(v) => void submit(v)} onStop={() => {}} busy={busy} placeholder={t("vsetup.tellPlaceholder")} />
      </div>
      {filled && (
        <p className="mt-2 text-sm text-text-secondary" aria-live="polite">
          {filled.length ? t("vsetup.tellFilled", { list: filled.join(", ") }) : t("vsetup.tellNothing")}
        </p>
      )}
    </section>
  );
}
