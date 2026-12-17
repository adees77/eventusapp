"use client";

import { ChevronDown, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { CATEGORY_ICON_OPTIONS, CategoryIcon } from "@/components/category-icon";
import { Field, Section, inputClass } from "@/components/panel";
import { Button } from "@/components/ui/button";
import { addCategory, removeCategory, updateCategory, updateSettings } from "@/lib/data/actions";
import type { Category, Locale } from "@/lib/data/types";
import { useAction } from "@/lib/data/use-action";
import { readPlatformSettings, useCategories, useCategoryVendorCounts, usePlatformSettings } from "@/lib/data/views/catalog";
import { LOCALES, useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";

/**
 * Admin: one list of categories. A tap opens the category: its name in every UI language,
 * the icon and the fixed fee the service keeps from each completed deal in it.
 */
export function CategoriesSection() {
  const { t } = useI18n();
  const categories = useCategories();
  const counts = useCategoryVendorCounts();
  const settings = usePlatformSettings();
  const [open, setOpen] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [icon, setIcon] = useState("tag");
  const { run, pending } = useAction();

  const add = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    void run(() => addCategory({ name: { ru: name, en: "" }, icon }), {
      success: t("acab.categoryAdded"),
      onSuccess: () => setName(""),
    });
  };

  return (
    <Section title={t("feed.categories")}>
      <p className="-mt-1 mb-3 text-sm text-text-secondary">{t("acab.categoriesHint")}</p>
      <ul className="flex flex-col gap-1.5">
        {categories.map((c) => (
          <CategoryRow
            key={c.id}
            category={c}
            count={counts[c.id] ?? 0}
            fee={settings.categoryFees?.[c.id]}
            open={open === c.id}
            onToggle={() => setOpen((x) => (x === c.id ? null : c.id))}
          />
        ))}
      </ul>
      <form className="mt-4 flex flex-wrap items-center gap-2" onSubmit={add}>
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder={t("acab.categoryName")}
          maxLength={60}
          required
          className={cn(inputClass, "min-w-0 flex-1 basis-56")}
        />
        <IconSelect value={icon} onChange={setIcon} />
        <Button type="submit" className="h-10 gap-1.5 px-4" pending={pending}>
          <Plus className="size-4" strokeWidth={1.7} />
          {t("acab.categoryAdd")}
        </Button>
      </form>
    </Section>
  );
}

function CategoryRow({
  category: c,
  count,
  fee,
  open,
  onToggle,
}: {
  category: Category;
  count: number;
  fee?: number;
  open: boolean;
  onToggle: () => void;
}) {
  const { t, l, money } = useI18n();
  const { run, pending } = useAction();
  const [names, setNames] = useState<Record<Locale, string>>(() => ({ ru: c.name.ru, en: c.name.en, ky: c.name.ky ?? "", uz: c.name.uz ?? "" }));
  const [icon, setIcon] = useState(c.icon);
  const [feeInput, setFeeInput] = useState(fee != null ? String(fee) : "");

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    void run(
      async () => {
        await updateCategory(c.id, { name: names, icon });
        const s = readPlatformSettings();
        const fees = { ...(s.categoryFees ?? {}) };
        if (feeInput.trim() === "") delete fees[c.id];
        else fees[c.id] = Math.max(0, Math.round(Number(feeInput) || 0));
        if (fees[c.id] !== s.categoryFees?.[c.id]) await updateSettings({ ...s, feeMode: "fixed", categoryFees: fees });
      },
      { success: t("acab.categorySaved"), onSuccess: onToggle },
    );
  };

  const remove = () => {
    if (count > 0) {
      toast.error(t("acab.categoryInUse", { n: count }));
      return;
    }
    if (!window.confirm(t("acab.categoryRemoveConfirm", { name: l(c.name) }))) return;
    void run(() => removeCategory(c.id), { success: t("acab.categoryRemoved") });
  };

  return (
    <li className={cn("rounded-2xl bg-foreground/[0.045] transition-colors", open && "bg-foreground/[0.06]")}>
      <button type="button" onClick={onToggle} aria-expanded={open} className="flex w-full items-center gap-2.5 px-3.5 py-2.5 text-left text-sm">
        <CategoryIcon id={c.id} icon={c.icon} className="size-4 shrink-0 text-muted-foreground" />
        <span className="min-w-0 flex-1 truncate">{l(c.name)}</span>
        <span className="shrink-0 text-xs text-muted-foreground tabular-nums">{fee ? money(fee) : t("acab.noFee")}</span>
        <span className="shrink-0 text-xs text-muted-foreground tabular-nums" title={t("acab.vendors")}>
          {count}
        </span>
        <ChevronDown className={cn("size-4 shrink-0 text-muted-foreground transition-transform", open && "rotate-180")} />
      </button>
      {open && (
        <form onSubmit={save} className="grid gap-3 px-3.5 pt-1 pb-3.5 sm:grid-cols-2">
          {LOCALES.map((loc) => (
            <Field key={loc} label={t(`lang.${loc}`)}>
              <input
                value={names[loc]}
                onChange={(e) => setNames((x) => ({ ...x, [loc]: e.target.value }))}
                placeholder={loc === "ru" ? "" : names.ru}
                required={loc === "ru"}
                maxLength={60}
                className={inputClass}
              />
            </Field>
          ))}
          <Field label={t("acab.categoryFee")} hint={t("acab.categoryFeeHint")}>
            <span className="flex items-center gap-2 text-sm text-text-secondary">
              <input
                type="number"
                inputMode="numeric"
                min={0}
                step={100}
                value={feeInput}
                placeholder="0"
                onChange={(e) => setFeeInput(e.target.value)}
                className={cn(inputClass, "tabular-nums")}
              />
              {t("acab.som")}
            </span>
          </Field>
          <Field label={t("acab.categoryIcon")}>
            <IconSelect value={icon} onChange={setIcon} />
          </Field>
          <div className="flex items-center gap-2 sm:col-span-2">
            <Button type="submit" className="h-10 px-5" pending={pending}>
              {t("common.save")}
            </Button>
            <button
              type="button"
              onClick={remove}
              disabled={pending}
              title={count > 0 ? t("acab.categoryInUse", { n: count }) : t("acab.categoryRemove")}
              className={cn(
                "ml-auto inline-flex h-10 items-center gap-1.5 rounded-full px-3.5 text-sm transition-colors",
                count > 0 ? "cursor-not-allowed text-muted-foreground/50" : "text-destructive hover:bg-destructive/10",
              )}
            >
              <Trash2 className="size-4" strokeWidth={1.6} />
              {t("acab.categoryRemove")}
            </button>
          </div>
        </form>
      )}
    </li>
  );
}

function IconSelect({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const { t } = useI18n();
  return (
    <span className="flex items-center gap-2">
      <CategoryIcon id={value} icon={value} className="size-4 shrink-0 text-muted-foreground" />
      <select value={value} onChange={(e) => onChange(e.target.value)} aria-label={t("acab.categoryIcon")} className={cn(inputClass, "w-auto min-w-[7.5rem]")}>
        {CATEGORY_ICON_OPTIONS.map((ic) => (
          <option key={ic} value={ic}>
            {ic}
          </option>
        ))}
      </select>
    </span>
  );
}
