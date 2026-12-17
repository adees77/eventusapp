"use client";

/** Vendor company profile form */
import { ImagePlus, Plus, Sparkles, X } from "lucide-react";
import Image from "next/image";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { Field, Section, inputClass, textareaClass } from "@/components/panel";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { updateVendor } from "@/lib/data/actions";
import { SOCIAL_KINDS, type CategoryId, type SocialKind, type Vendor } from "@/lib/data/types";
import { useCategories } from "@/lib/data/views/catalog";
import { readPhoto } from "@/lib/photos";
import { cn } from "@/lib/utils";
import { SOCIAL_LABEL, SocialIcon } from "@/components/vendor-profile/social-links";
import { useI18n } from "@/lib/i18n";
import { useAction } from "@/lib/data/use-action";

export function VendorProfileForm({ vendor }: { vendor: Vendor }) {
  const { run } = useAction();
  const { t, l, cl: locale } = useI18n();
  const categories = useCategories();
  const [name, setName] = useState(vendor.name);
  const [tagline, setTagline] = useState(vendor.tagline[locale]);
  const [description, setDescription] = useState(vendor.description[locale]);
  const [phone, setPhone] = useState(vendor.phone);
  const [prepay, setPrepay] = useState(String(vendor.prepayPercent));
  const [portfolio, setPortfolio] = useState(vendor.portfolio);
  const [extra, setExtra] = useState<CategoryId[]>(vendor.extraCategories ?? []);
  const [custom, setCustom] = useState<string[]>(vendor.customDirections ?? []);
  const [customInput, setCustomInput] = useState("");
  const [socials, setSocials] = useState<Partial<Record<SocialKind, string>>>(vendor.socials ?? (vendor.instagram ? { instagram: vendor.instagram } : {}));
  const fileRef = useRef<HTMLInputElement>(null);

  /** Photos from the phone or computer: the vendor's own work only */
  async function addPhotos(files: FileList | null) {
    if (!files?.length) return;
    try {
      const read = await Promise.all([...files].slice(0, 12).map((f) => readPhoto(f, 1600)));
      setPortfolio((p) => [...p, ...read].slice(0, 20));
    } catch {
      toast.error(t("vsetup.photoError"));
    }
  }

  function addCustom() {
    const d = customInput.replace(/\s+/g, " ").trim().slice(0, 40);
    if (d.length < 2) return;
    if (!custom.some((x) => x.toLowerCase() === d.toLowerCase())) setCustom((c) => [...c, d].slice(0, 20));
    setCustomInput("");
  }

  return (
    <form
      className="grid gap-6 lg:grid-cols-[1fr_1fr]"
      onSubmit={(e) => {
        e.preventDefault();
        void run(
          () =>
            updateVendor(vendor.id, {
          name: name.trim().slice(0, 80) || vendor.name,
          tagline: { ...vendor.tagline, [locale]: tagline.trim().slice(0, 120) },
          description: { ...vendor.description, [locale]: description.trim().slice(0, 1500) },
          phone: phone.trim().slice(0, 30),
          prepayPercent: Number(prepay),
          portfolio,
          cover: portfolio[0] ?? vendor.cover,
          extraCategories: extra,
          customDirections: custom,
          socials,
            }),
          { success: t("common.saved") },
        );
      }}
    >
      <section className="flex items-start gap-4 rounded-3xl bg-card p-4 md:p-6 lg:col-span-2">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-secondary text-primary">
          <Sparkles className="size-4.5" strokeWidth={1.75} />
        </span>
        <label className="min-w-0 flex-1 cursor-pointer" htmlFor="ai-assistant">
          <span className="block font-heading text-lg tracking-[-0.02em]">{t("vp.aiTitle")}</span>
          <span className="mt-1 block text-sm leading-relaxed text-text-secondary">{t("vp.aiHint")}</span>
        </label>
        <Switch
          id="ai-assistant"
          checked={vendor.aiAssistant !== false}
          onCheckedChange={(on) => void run(() => updateVendor(vendor.id, { aiAssistant: on }), { success: on ? t("vp.aiOn") : t("vp.aiOff") })}
        />
      </section>
      <Section title={t("vp.profile")}>
        <div className="flex flex-col gap-4">
          <Field label={t("vp.name")}>
            <input value={name} onChange={(e) => setName(e.target.value)} className={inputClass} maxLength={80} />
          </Field>
          <Field label={t("vp.tagline")}>
            <input value={tagline} onChange={(e) => setTagline(e.target.value)} className={inputClass} maxLength={120} />
          </Field>
          <Field label={t("vp.descriptionLabel")}>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={5}
              className={textareaClass}
              maxLength={1500}
            />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label={t("vp.phone")}>
              <input value={phone} onChange={(e) => setPhone(e.target.value)} className={inputClass} inputMode="tel" maxLength={30} />
            </Field>
            <Field label={t("vp.prepayPercent")}>
              <input type="number" min={0} max={100} value={prepay} onChange={(e) => setPrepay(e.target.value)} className={inputClass} />
            </Field>
          </div>
        </div>
      </Section>
      <Section title={t("vendor.portfolio")}>
        <div className="grid grid-cols-3 gap-2">
          {portfolio.map((p) => (
            <div key={p} className="group relative aspect-square overflow-hidden rounded-lg bg-muted">
              <Image src={p} alt="" fill sizes="120px" className="object-cover" />
              <button
                type="button"
                onClick={() => setPortfolio((list) => list.filter((x) => x !== p))}
                className="absolute top-1.5 right-1.5 flex size-7 items-center justify-center rounded-full bg-card/90 text-foreground opacity-100 transition-opacity sm:opacity-0 sm:group-hover:opacity-100"
                aria-label={t("common.delete")}
              >
                <X className="size-3.5" />
              </button>
            </div>
          ))}
        </div>
        <Button type="button" variant="outline" className="mt-4 h-10 px-4" onClick={() => fileRef.current?.click()}>
          <ImagePlus />
          {t("vp.portfolioUpload")}
        </Button>
        <input ref={fileRef} type="file" accept="image/*" multiple hidden onChange={(e) => void addPhotos(e.target.files)} />
      </Section>
      <Section title={t("vp.directions")}>
        <p className="-mt-1 mb-3 text-sm text-text-secondary">{t("vp.directionsHint")}</p>
        <div className="flex flex-wrap gap-1.5">
          {categories.map((c) => {
            const main = c.id === vendor.category;
            const on = main || extra.includes(c.id);
            return (
              <button
                key={c.id}
                type="button"
                disabled={main}
                aria-pressed={on}
                onClick={() => setExtra((x) => (x.includes(c.id) ? x.filter((y) => y !== c.id) : [...x, c.id]))}
                className={cn(
                  "h-9 rounded-full px-4 text-sm transition-colors",
                  on ? "bg-ink text-white" : "bg-foreground/[0.05] text-text-secondary hover:bg-foreground/[0.09]",
                  main && "cursor-default",
                )}
              >
                {l(c.name)}
              </button>
            );
          })}
          {custom.map((d) => (
            <span key={d} className="inline-flex h-9 items-center gap-1 rounded-full bg-secondary pr-1.5 pl-4 text-sm text-primary">
              {d}
              <button type="button" onClick={() => setCustom((c) => c.filter((x) => x !== d))} className="flex size-6 items-center justify-center rounded-full hover:bg-primary/10" aria-label={t("common.delete")}>
                <X className="size-3.5" />
              </button>
            </span>
          ))}
        </div>
        <div className="mt-3 flex gap-2">
          <input
            value={customInput}
            onChange={(e) => setCustomInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                addCustom();
              }
            }}
            placeholder={t("vp.customDirection")}
            className={inputClass}
            maxLength={40}
          />
          <Button type="button" variant="outline" className="h-10 px-3" onClick={addCustom} disabled={customInput.trim().length < 2} aria-label={t("vp.addDirection")}>
            <Plus />
          </Button>
        </div>
      </Section>
      <Section title={t("vp.socials")}>
        <p className="-mt-1 mb-3 text-sm text-text-secondary">{t("vp.socialsHint")}</p>
        <div className="flex flex-col gap-2">
          {SOCIAL_KINDS.map((k) => (
            <label key={k} className="flex items-center gap-2">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-foreground/[0.05]" title={SOCIAL_LABEL[k] || t("profile.website")}>
                <SocialIcon kind={k} className="size-4" />
              </span>
              <input
                value={socials[k] ?? ""}
                onChange={(e) => setSocials((x) => ({ ...x, [k]: e.target.value }))}
                placeholder={k === "website" ? "example.kg" : k === "whatsapp" ? "+996 555 000 000" : `${SOCIAL_LABEL[k]}: @name`}
                className={inputClass}
                maxLength={200}
                inputMode={k === "whatsapp" ? "tel" : "url"}
                aria-label={SOCIAL_LABEL[k] || t("profile.website")}
              />
            </label>
          ))}
        </div>
      </Section>
      <div className="lg:col-span-2">
        <Button type="submit" className="h-11 px-6">
          {t("common.save")}
        </Button>
      </div>
    </form>
  );
}
