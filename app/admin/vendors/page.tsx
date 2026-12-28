"use client";

import { MoreHorizontal, Plus, Search } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { VendorBlockDialog } from "@/components/admin/vendor-block-dialog";
import { Field, PageHeader, Segmented, inputClass } from "@/components/panel";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { NativeSelect } from "@/components/ui/native-select";
import { Monogram, VerifiedSeal } from "@/components/vendor/badges";
import { createVendor, updateVendor } from "@/lib/data/actions";
import { CATEGORY_PHOTOS, PHOTOS, unsplash } from "@/lib/data/seed/photos";
import { CITIES } from "@/lib/data/seed/catalog";
import { useAdminVendors, useSuggestedDirections, type AdminVendorFilter } from "@/lib/data/views/admin";
import { useCategories } from "@/lib/data/views/catalog";
import type { CategoryId, Vendor } from "@/lib/data/types";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { routes } from "@/lib/routes";
import { useAction } from "@/lib/data/use-action";
import { useIsDemo } from "@/lib/demo/mode";

export default function AdminVendors() {
  const { run } = useAction();
  const demo = useIsDemo();
  const { t, tn, l } = useI18n();
  const [q, setQ] = useState("");
  const [editing, setEditing] = useState<Vendor | "new" | null>(null);
  const [blocking, setBlocking] = useState<Vendor | null>(null);
  const [f, setF] = useState<AdminVendorFilter>("all");
  const { rows, total, unverified, hidden, blocked } = useAdminVendors(q, f);
  const categories = useCategories();
  const catName = (id: CategoryId) => l(categories.find((c) => c.id === id)?.name);

  return (
    <div>
      <PageHeader
        title={t("admin.title")}
        subtitle={tn("admin.count", total)}
        action={
          // a real vendor signs up with their own account; the panel adds made-up ones only in the demo
          demo && (
            <Button className="h-10 px-4" onClick={() => setEditing("new")}>
              <Plus />
              {t("admin.add")}
            </Button>
          )
        }
      />

      <div className="mt-6">
        <Segmented
          value={f}
          onChange={setF}
          options={[
            { value: "all", label: `${t("common.all")} · ${total}` },
            { value: "unverified", label: `${t("acab.unverified")} · ${unverified}` },
            { value: "hidden", label: `${t("admin.hidden")} · ${hidden}` },
            { value: "blocked", label: `${t("acab.blockedAccounts")} · ${blocked}` },
          ]}
        />
      </div>

      <SuggestedDirections />

      <label className="relative mt-4 block max-w-sm">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" strokeWidth={1.5} />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("admin.search")} className={cn(inputClass, "pl-9")} />
      </label>

      <div className="mt-4 overflow-hidden rounded-2xl bg-card">
        <div className="hidden grid-cols-[1fr_160px_120px_72px_72px_120px_40px] gap-4 border-b border-border px-4 py-3 text-xs text-muted-foreground md:grid">
          <span>{t("admin.name")}</span>
          <span>{t("admin.category")}</span>
          <span>{t("admin.city")}</span>
          <span className="text-right">{t("admin.rating")}</span>
          <span className="text-right">{t("admin.offers")}</span>
          <span>{t("admin.status")}</span>
          <span />
        </div>
        <ul className="divide-y divide-border">
          {rows.map(({ vendor: v, activeOffers: offers, blocked }) => {
            const status = t(blocked ? "acab.accountBlocked" : v.hidden ? "admin.hidden" : "admin.visible");
            return (
              <li
                key={v.id}
                className={cn(
                  "grid grid-cols-[1fr_40px] items-center gap-x-4 gap-y-1 px-4 py-3 md:grid-cols-[1fr_160px_120px_72px_72px_120px_40px]",
                  (blocked || v.hidden) && "bg-muted/40",
                )}
              >
                <div className="flex min-w-0 items-center gap-3">
                  <Monogram name={v.name} className="size-9 rounded-lg text-sm" />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      {blocked ? (
                        <span className="truncate text-sm font-medium text-muted-foreground">{v.name}</span>
                      ) : (
                        <Link
                          href={routes.adminVendor(v.slug)}
                          className={cn("truncate text-sm font-medium hover:underline", v.hidden && "text-muted-foreground")}
                        >
                          {v.name}
                        </Link>
                      )}
                      {!blocked && v.verified && <VerifiedSeal />}
                    </div>
                    {!blocked && (v.customDirections?.length ?? 0) > 0 && (
                      <div className="mt-0.5 truncate text-xs text-primary">{v.customDirections!.join(" · ")}</div>
                    )}
                    <div className="truncate text-xs text-muted-foreground md:hidden">
                      {blocked ? status : `${catName(v.category)} · ${l(CITIES[v.city])} · ${status}`}
                    </div>
                  </div>
                </div>
                <span className="hidden truncate text-sm text-text-secondary md:block">{!blocked && catName(v.category)}</span>
                <span className="hidden text-sm text-text-secondary md:block">{!blocked && l(CITIES[v.city])}</span>
                <span className="hidden text-right text-sm tabular-nums md:block">{!blocked && (v.rating ? v.rating.toFixed(1) : "—")}</span>
                <span className="hidden text-right text-sm tabular-nums md:block">{!blocked && offers}</span>
                <span className="hidden items-center gap-1.5 text-xs text-text-secondary md:flex">
                  <span className={cn("size-1.5 shrink-0 rounded-full", blocked ? "bg-destructive" : v.hidden ? "bg-muted-foreground" : "bg-success")} />
                  {status}
                </span>
                <DropdownMenu>
                  <DropdownMenuTrigger
                    render={
                      <button
                        type="button"
                        className="row-span-1 flex size-9 items-center justify-center justify-self-end rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground"
                        aria-label={t("common.more")}
                      />
                    }
                  >
                    <MoreHorizontal className="size-4" />
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-56">
                    {!blocked && (
                      <>
                        <DropdownMenuItem render={<Link href={routes.adminVendor(v.slug)} />}>{t("acab.openProfile")}</DropdownMenuItem>
                        <DropdownMenuItem onClick={() => setEditing(v)}>{t("admin.edit")}</DropdownMenuItem>
                        <DropdownMenuItem onClick={() => run(() => updateVendor(v.id, { hidden: !v.hidden }))}>
                          {v.hidden ? t("admin.show") : t("admin.hide")}
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={() => run(() => updateVendor(v.id, { verified: !v.verified }))}>
                          {v.verified ? t("admin.unverify") : t("admin.verify")}
                        </DropdownMenuItem>
                      </>
                    )}
                    <DropdownMenuItem className={cn(!blocked && "text-destructive")} onClick={() => setBlocking(v)}>
                      {t(blocked ? "acab.unblockAccount" : "acab.blockAccount")}
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </li>
            );
          })}
        </ul>
      </div>

      <VendorBlockDialog vendor={blocking} onClose={() => setBlocking(null)} />

      <Dialog open={editing !== null} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{editing === "new" ? t("admin.add") : t("admin.edit")}</DialogTitle>
          </DialogHeader>
          {editing !== null && (
            <VendorForm
              key={editing === "new" ? "new" : editing.id}
              initial={editing === "new" ? null : editing}
              onDone={() => setEditing(null)}
            />
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

/** Directions vendors named in their own words (by hand or via the AI assistant): candidates for new categories */
function SuggestedDirections() {
  const { t } = useI18n();
  const list = useSuggestedDirections();
  if (!list.length) return null;
  return (
    <div className="mt-4 rounded-2xl bg-cream p-4">
      <div className="text-sm font-medium">{t("acab.suggestedDirections")}</div>
      <p className="mt-0.5 text-xs text-text-secondary">{t("acab.suggestedDirectionsHint")}</p>
      <div className="mt-3 flex flex-wrap gap-1.5">
        {list.map(({ name, count }) => (
          <span key={name} className="inline-flex h-8 items-center gap-1.5 rounded-full bg-card px-3 text-sm">
            {name}
            <span className="text-xs text-muted-foreground tabular-nums">{count}</span>
          </span>
        ))}
      </div>
    </div>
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
          void run(
            () =>
              createVendor({
                name,
                owner,
                category,
                city,
                tagline: tl,
                cover: unsplash(PHOTOS[CATEGORY_PHOTOS[category]][0], 1600, 900),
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
