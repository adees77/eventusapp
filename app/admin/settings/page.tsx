"use client";

import { Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { AccountSection } from "@/components/cabinet/account-section";
import { CATEGORY_ICON_OPTIONS, CategoryIcon } from "@/components/category-icon";
import { Field, PageHeader, Section, inputClass } from "@/components/panel";
import { Button } from "@/components/ui/button";
import { addCategory, removeCategory, updateSettings } from "@/lib/data/actions";
import { DOC_KINDS } from "@/lib/data/policies";
import { useDataStore } from "@/lib/data/store";
import { useIsDemo } from "@/lib/demo/mode";
import { readPlatformSettings, useCategories, useCategoryVendorCounts } from "@/lib/data/views/catalog";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { useAction } from "@/lib/data/use-action";

export default function AdminSettings() {
  const { t, l } = useI18n();
  const categories = useCategories();
  const vendorCounts = useCategoryVendorCounts();
  const [s, setS] = useState(readPlatformSettings);
  const [catRu, setCatRu] = useState("");
  const [catEn, setCatEn] = useState("");
  const [catIcon, setCatIcon] = useState("tag");
  const demo = useIsDemo();
  const { run, pending } = useAction();
  const handleAddCategory = (e: React.FormEvent) => {
    e.preventDefault();
    if (!catRu.trim()) return;
    void run(() => addCategory({ name: { ru: catRu, en: catEn }, icon: catIcon }), {
      success: t("acab.categoryAdded"),
      onSuccess: () => {
        setCatRu("");
        setCatEn("");
      },
    });
  };
  const save = (e: React.FormEvent) => {
    e.preventDefault();
    void run(() => updateSettings({ ...s, feeMode: "fixed" }), { success: t("common.saved"), onSuccess: () => setS(readPlatformSettings()) });
  };
  const saveBtn = (
    <div className="sm:col-span-3">
      <Button type="submit" className="h-10 px-5" pending={pending}>
        {t("common.save")}
      </Button>
    </div>
  );
  return (
    <div className="flex max-w-3xl flex-col gap-6">
      <PageHeader title={t("acab.settings")} />
      <Section title={t("acab.categoryFees")}>
        <form className="flex flex-col gap-4" onSubmit={save}>
          <p className="text-sm text-text-secondary">{t("acab.categoryFeesHint")}</p>
          <ul className="flex flex-col">
            {categories.map((c) => (
              <li key={c.id} className="flex items-center justify-between gap-4 py-2 [&+&]:border-t [&+&]:border-foreground/[0.06]">
                <span className="flex min-w-0 items-center gap-2.5 text-sm">
                  <CategoryIcon id={c.id} icon={c.icon} className="size-4 shrink-0 text-text-secondary" />
                  <span className="truncate">{l(c.name)}</span>
                </span>
                <label className="flex shrink-0 items-center gap-2 text-sm text-text-secondary">
                  <input
                    type="number"
                    inputMode="numeric"
                    min={0}
                    step={100}
                    value={s.categoryFees?.[c.id] ?? ""}
                    placeholder="0"
                    onChange={(e) => {
                      const next = { ...(s.categoryFees ?? {}) };
                      if (e.target.value === "") delete next[c.id];
                      else next[c.id] = Math.max(0, Number(e.target.value));
                      setS({ ...s, feeMode: "fixed", categoryFees: next });
                    }}
                    className={cn(inputClass, "w-32 text-right tabular-nums")}
                    aria-label={l(c.name)}
                  />
                  {t("acab.som")}
                </label>
              </li>
            ))}
          </ul>
          <div>
            <Button type="submit" className="h-10 px-5" pending={pending}>
              {t("common.save")}
            </Button>
          </div>
        </form>
      </Section>

      <Section title={t("acab.money")}>
        <form className="grid gap-4 sm:grid-cols-3" onSubmit={save}>
          <Field label={t("acab.prepayDefault")} hint={t("acab.prepayHint")}>
            <input
              type="number"
              min={0}
              max={100}
              value={s.defaultPrepayPercent}
              onChange={(e) => setS({ ...s, defaultPrepayPercent: Number(e.target.value) })}
              className={inputClass}
            />
          </Field>
          <Field label={t("acab.autoRelease")} hint={t("acab.autoReleaseHint")}>
            <input
              type="number"
              min={0}
              max={60}
              value={s.autoReleaseDays}
              onChange={(e) => setS({ ...s, autoReleaseDays: Number(e.target.value) })}
              className={inputClass}
            />
          </Field>
          {saveBtn}
        </form>
      </Section>

      <Section title={t("mod.setVerification")}>
        <form className="grid gap-4 sm:grid-cols-3" onSubmit={save}>
          <div className="sm:col-span-3">
            <div className="mb-2 text-sm">{t("mod.requiredDocs")}</div>
            <div className="flex flex-wrap gap-1.5">
              {DOC_KINDS.map((k) => {
                const on = s.requiredDocs.includes(k);
                return (
                  <button
                    key={k}
                    type="button"
                    aria-pressed={on}
                    onClick={() => setS({ ...s, requiredDocs: on ? s.requiredDocs.filter((x) => x !== k) : [...s.requiredDocs, k] })}
                    className={cn(
                      "h-9 rounded-full px-4 text-sm transition-colors",
                      on ? "bg-ink text-white" : "bg-foreground/[0.05] text-text-secondary hover:bg-foreground/[0.09]",
                    )}
                  >
                    {t(`mod.docKind.${k}`)}
                  </button>
                );
              })}
            </div>
          </div>
          <Toggle
            className="sm:col-span-3"
            checked={s.hideUnverified}
            onChange={(v) => setS({ ...s, hideUnverified: v })}
            label={t("mod.hideUnverified")}
            hint={t("mod.hideUnverifiedHint")}
          />
          <Toggle
            className="sm:col-span-3"
            checked={s.hidePrices}
            onChange={(v) => setS({ ...s, hidePrices: v })}
            label={t("mod.hidePrices")}
            hint={t("mod.hidePricesHint")}
          />
          {saveBtn}
        </form>
      </Section>

      <Section title={t("mod.setModeration")}>
        <form className="grid gap-4 sm:grid-cols-3" onSubmit={save}>
          <Field label={t("mod.autoHide")} hint={t("mod.autoHideHint")}>
            <input
              type="number"
              min={0}
              max={20}
              value={s.autoHideComplaints}
              onChange={(e) => setS({ ...s, autoHideComplaints: Number(e.target.value) })}
              className={inputClass}
            />
          </Field>
          <Field label={t("mod.lowRating")} hint={t("mod.lowRatingHint")}>
            <input
              type="number"
              min={1}
              max={4}
              value={s.lowRatingThreshold}
              onChange={(e) => setS({ ...s, lowRatingThreshold: Number(e.target.value) })}
              className={inputClass}
            />
          </Field>
          <Toggle
            className="sm:col-span-3"
            checked={s.notifyOnComplaint}
            onChange={(v) => setS({ ...s, notifyOnComplaint: v })}
            label={t("mod.notifyComplaint")}
          />
          {saveBtn}
        </form>
      </Section>

      <Section title={t("mod.setSupport")}>
        <form className="grid gap-4 sm:grid-cols-3" onSubmit={save}>
          <Field label={t("mod.supportPhone")}>
            <input type="tel" value={s.supportPhone} onChange={(e) => setS({ ...s, supportPhone: e.target.value })} className={inputClass} maxLength={40} />
          </Field>
          <Field label={t("mod.supportEmail")} hint={t("mod.supportHint")}>
            <input type="email" value={s.supportEmail} onChange={(e) => setS({ ...s, supportEmail: e.target.value })} className={inputClass} maxLength={80} />
          </Field>
          {saveBtn}
        </form>
      </Section>
      <Section title={t("feed.categories")}>
        <ul className="grid gap-2 sm:grid-cols-2">
          {categories.map((c) => {
            const count = vendorCounts[c.id] ?? 0;
            return (
              <li key={c.id} className="flex items-center gap-2.5 rounded-lg bg-foreground/[0.045] px-3 py-2 text-sm">
                <CategoryIcon id={c.id} icon={c.icon} className="size-4 shrink-0 text-muted-foreground" />
                <span className="min-w-0 flex-1 truncate">{l(c.name)}</span>
                <span className="text-xs text-muted-foreground tabular-nums">{count}</span>
                <button
                  type="button"
                  disabled={pending}
                  title={count > 0 ? t("acab.categoryInUse", { n: count }) : t("acab.categoryRemove")}
                  aria-label={t("acab.categoryRemove")}
                  onClick={() => {
                    if (count > 0) {
                      toast.error(t("acab.categoryInUse", { n: count }));
                      return;
                    }
                    if (!window.confirm(t("acab.categoryRemoveConfirm", { name: l(c.name) }))) return;
                    void run(() => removeCategory(c.id), { success: t("acab.categoryRemoved") });
                  }}
                  className={cn(
                    "inline-flex size-7 shrink-0 items-center justify-center rounded-md transition-colors",
                    count > 0
                      ? "cursor-not-allowed text-muted-foreground/40"
                      : "text-muted-foreground hover:bg-destructive/10 hover:text-destructive",
                  )}
                >
                  <Trash2 className="size-3.5" strokeWidth={1.6} />
                </button>
              </li>
            );
          })}
        </ul>
        <form className="mt-4 grid gap-3 border-t border-border/60 pt-4 sm:grid-cols-[1fr_1fr_auto_auto]" onSubmit={handleAddCategory}>
          <input
            value={catRu}
            onChange={(e) => setCatRu(e.target.value)}
            placeholder={t("acab.categoryNameRu")}
            maxLength={60}
            required
            className={inputClass}
          />
          <input
            value={catEn}
            onChange={(e) => setCatEn(e.target.value)}
            placeholder={t("acab.categoryNameEn")}
            maxLength={60}
            className={inputClass}
          />
          <div className="flex items-center gap-2">
            <CategoryIcon id={catIcon} icon={catIcon} className="size-4 shrink-0 text-muted-foreground" />
            <select
              value={catIcon}
              onChange={(e) => setCatIcon(e.target.value)}
              aria-label={t("acab.categoryIcon")}
              className={cn(inputClass, "w-auto min-w-[7.5rem]")}
            >
              {CATEGORY_ICON_OPTIONS.map((ic) => (
                <option key={ic} value={ic}>
                  {ic}
                </option>
              ))}
            </select>
          </div>
          <Button type="submit" className="h-10 gap-1.5 px-4" pending={pending}>
            <Plus className="size-4" strokeWidth={1.7} />
            {t("acab.categoryAdd")}
          </Button>
        </form>
      </Section>
      {demo && (
      <Section title={t("acab.demoData")}>
        <p className="text-sm text-text-secondary">{t("acab.demoDataHint")}</p>
        <Button
          variant="outline"
          className="mt-4 h-10 px-4"
          onClick={() => {
            if (!window.confirm(t("demo.resetConfirm"))) return;
            useDataStore.getState().resetDemo();
            toast.success(t("demo.resetDone"));
          }}
        >
          {t("demo.reset")}
        </Button>
      </Section>
      )}
      <AccountSection />
    </div>
  );
}

function Toggle({
  checked,
  onChange,
  label,
  hint,
  className,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
  hint?: string;
  className?: string;
}) {
  return (
    <label className={cn("flex cursor-pointer items-start justify-between gap-4 rounded-2xl bg-foreground/[0.035] px-4 py-3", className)}>
      <span>
        <span className="block text-sm">{label}</span>
        {hint && <span className="mt-0.5 block text-xs text-muted-foreground">{hint}</span>}
      </span>
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="peer sr-only" />
      <span
        aria-hidden
        className="relative mt-0.5 h-6 w-10 shrink-0 rounded-full bg-foreground/15 transition-colors peer-checked:bg-primary peer-focus-visible:ring-2 peer-focus-visible:ring-ring after:absolute after:top-0.5 after:left-0.5 after:size-5 after:rounded-full after:bg-white after:shadow-sm after:transition-transform peer-checked:after:translate-x-4"
      />
    </label>
  );
}
