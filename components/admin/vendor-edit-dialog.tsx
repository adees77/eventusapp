"use client";

import { useState } from "react";
import { Field, inputClass } from "@/components/panel";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { NativeSelect } from "@/components/ui/native-select";
import { createVendor, updateVendor } from "@/lib/data/actions";
import { CITIES } from "@/lib/data/seed/catalog";
import { CATEGORY_PHOTOS, PHOTOS, unsplash } from "@/lib/data/seed/photos";
import type { CategoryId, Vendor } from "@/lib/data/types";
import { useAction } from "@/lib/data/use-action";
import { useCategories } from "@/lib/data/views/catalog";
import { useI18n } from "@/lib/i18n";

export function VendorEditDialog({ editing, onClose }: { editing: Vendor | "new" | null; onClose: () => void }) {
  const { t } = useI18n();
  return (
    <Dialog open={editing !== null} onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{editing === "new" ? t("admin.add") : t("admin.edit")}</DialogTitle>
        </DialogHeader>
        {editing !== null && (
          <VendorForm
            key={editing === "new" ? "new" : editing.id}
            initial={editing === "new" ? null : editing}
            onDone={onClose}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

function VendorForm({ initial, onDone }: { initial: Vendor | null; onDone: () => void }) {
  const { run } = useAction();
  const { t, l, cl: locale } = useI18n();
  const categories = useCategories();
  const [name, setName] = useState(initial?.name ?? "");
  const [owner, setOwner] = useState("");
  const [category, setCategory] = useState<CategoryId>(initial?.category ?? "cars");
  const [city, setCity] = useState(initial?.city ?? "bishkek");
  const [tagline, setTagline] = useState(initial?.tagline[locale] ?? "");
  const valid = name.trim().length > 1;

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (!valid) return;
        const tl = { ru: tagline.trim(), en: tagline.trim() };
        if (initial) {
          void run(() => updateVendor(initial.id, { name: name.trim(), category, city, tagline: { ...initial.tagline, [locale]: tagline.trim() } }), {
            success: t("common.saved"),
            onSuccess: onDone,
          });
        } else {
          const sample = PHOTOS[CATEGORY_PHOTOS[category]]?.[0];
          void run(
            () =>
              createVendor({
                name,
                owner,
                category,
                city,
                tagline: tl,
                cover: sample ? unsplash(sample, 1600, 900) : undefined,
              }),
            { success: t("admin.created"), onSuccess: onDone },
          );
        }
      }}
    >
      <Field label={t("admin.name")}>
        <input value={name} onChange={(e) => setName(e.target.value)} className={inputClass} maxLength={80} required />
      </Field>
      {!initial && (
        <Field label={t("admin.owner")}>
          <input value={owner} onChange={(e) => setOwner(e.target.value)} className={inputClass} maxLength={80} />
        </Field>
      )}
      <div className="grid grid-cols-2 gap-3">
        <Field label={t("admin.category")}>
          <NativeSelect value={category} onChange={(e) => setCategory(e.target.value as CategoryId)}>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {l(c.name)}
              </option>
            ))}
          </NativeSelect>
        </Field>
        <Field label={t("admin.city")}>
          <NativeSelect value={city} onChange={(e) => setCity(e.target.value)}>
            {Object.entries(CITIES).map(([id, n]) => (
              <option key={id} value={id}>
                {l(n)}
              </option>
            ))}
          </NativeSelect>
        </Field>
      </div>
      <Field label={t("vp.tagline")}>
        <input value={tagline} onChange={(e) => setTagline(e.target.value)} className={inputClass} maxLength={120} />
      </Field>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone}>
          {t("common.cancel")}
        </Button>
        <Button type="submit" disabled={!valid}>
          {t("common.save")}
        </Button>
      </DialogFooter>
    </form>
  );
}
