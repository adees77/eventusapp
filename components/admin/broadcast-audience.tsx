"use client";

import { useState } from "react";
import { Search, Users } from "lucide-react";
import { Field, inputClass } from "@/components/panel";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { adminBroadcastRequest, type BroadcastCandidate, type BroadcastDays, type BroadcastFilters } from "@/lib/admin/broadcasts";
import { useI18n } from "@/lib/i18n";

const INITIAL: BroadcastFilters = { role: "all", activity: "all", days: 30, maxPosts: null, maxRequests: null };

export function BroadcastAudience({ open, onOpenChange, onSelect }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSelect: (ids: string[]) => void;
}) {
  const { t, date } = useI18n();
  const [filters, setFilters] = useState(INITIAL);
  const [result, setResult] = useState<BroadcastCandidate[] | null>(null);
  const [chosen, setChosen] = useState<Set<string>>(new Set());
  const [query, setQuery] = useState("");
  const [visible, setVisible] = useState(40);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const needle = query.trim().toLowerCase();
  const matching = (result ?? []).filter((person) => `${person.name} ${person.email ?? ""}`.toLowerCase().includes(needle));

  function update(patch: Partial<BroadcastFilters>) {
    setFilters((value) => ({ ...value, ...patch }));
    setResult(null);
    setChosen(new Set());
    setFailed(false);
    onSelect([]);
  }

  function select(ids: Set<string>) {
    setChosen(ids);
    onSelect([...ids]);
  }

  async function preview() {
    setBusy(true);
    setFailed(false);
    try {
      const { recipients } = await adminBroadcastRequest<{ recipients: BroadcastCandidate[] }>("", { action: "preview", ...filters });
      setResult(recipients);
      select(new Set(recipients.map(({ id }) => id)));
      setQuery("");
      setVisible(40);
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="flex flex-col gap-0 p-0 data-[side=right]:w-full data-[side=right]:sm:max-w-lg">
        <SheetHeader className="border-b border-border p-5 pr-12">
          <SheetTitle>{t("broadcast.audience")}</SheetTitle>
          <SheetDescription>{t("broadcast.audienceHint")}</SheetDescription>
        </SheetHeader>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
          <fieldset disabled={busy} className="grid gap-3 sm:grid-cols-2">
            <Field label={t("broadcast.role")}>
              <select className={inputClass} aria-label={t("broadcast.role")} value={filters.role} onChange={(e) => update({ role: e.target.value as BroadcastFilters["role"] })}>
                <option value="all">{t("broadcast.allUsers")}</option>
                <option value="client">{t("admin.appUpdates.clients")}</option>
                <option value="vendor">{t("admin.appUpdates.vendors")}</option>
              </select>
            </Field>
            <Field label={t("broadcast.activity")}>
              <select className={inputClass} aria-label={t("broadcast.activity")} value={filters.activity} onChange={(e) => update({ activity: e.target.value as BroadcastFilters["activity"] })}>
                <option value="all">{t("admin.appUpdates.anyActivity")}</option>
                <option value="active">{t("broadcast.active")}</option>
                <option value="inactive">{t("broadcast.inactive")}</option>
              </select>
            </Field>
            <Field label={t("broadcast.period")}>
              <select className={inputClass} aria-label={t("broadcast.period")} value={filters.days} onChange={(e) => update({ days: Number(e.target.value) as BroadcastDays })}>
                {[7, 30, 90].map((days) => <option key={days} value={days}>{t("broadcast.days", { n: days })}</option>)}
              </select>
            </Field>
            {filters.role === "vendor" && (
              <>
                <Field label={t("broadcast.maxPosts")}>
                  <input className={inputClass} type="number" min={0} max={10_000} value={filters.maxPosts ?? ""} placeholder={t("broadcast.any")}
                    onChange={(e) => update({ maxPosts: e.target.value === "" ? null : e.target.valueAsNumber })} />
                </Field>
                <Field label={t("broadcast.maxRequests")}>
                  <input className={inputClass} type="number" min={0} max={10_000} value={filters.maxRequests ?? ""} placeholder={t("broadcast.any")}
                    onChange={(e) => update({ maxRequests: e.target.value === "" ? null : e.target.valueAsNumber })} />
                </Field>
              </>
            )}
            <div className="sm:col-span-2">
              <Button type="button" variant="outline" className="mt-1 min-h-9" pending={busy} onClick={() => void preview()}>
                <Users />{t("broadcast.preview")}
              </Button>
            </div>
          </fieldset>
          {failed && <p role="alert" className="mt-3 text-sm text-destructive">{t("broadcast.error")}</p>}
          {result?.length === 0 && <p role="status" className="mt-4 text-sm text-text-secondary">{t("broadcast.emptyAudience")}</p>}
          {!!result?.length && (
            <div className="mt-5 border-t border-border pt-4">
              <label className="flex items-center gap-2 rounded-xl bg-muted px-3">
                <Search aria-hidden className="size-4 text-muted-foreground" />
                <input className="min-h-10 min-w-0 flex-1 bg-transparent text-sm outline-none" value={query}
                  onChange={(e) => { setQuery(e.target.value); setVisible(40); }} placeholder={t("broadcast.search")} aria-label={t("broadcast.search")} />
              </label>
              <div className="my-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span role="status" className="text-text-secondary">{t("broadcast.selected", { n: chosen.size })}</span>
                <div className="flex gap-2">
                  <Button type="button" variant="ghost" size="sm" onClick={() => select(new Set([...chosen, ...matching.map(({ id }) => id)]))}>
                    {t("broadcast.selectShown")}
                  </Button>
                  <Button type="button" variant="ghost" size="sm" onClick={() => select(new Set([...chosen].filter((id) => !matching.some((x) => x.id === id))))}>
                    {t("broadcast.clearShown")}
                  </Button>
                </div>
              </div>
              <ul className="space-y-1">
                {matching.slice(0, visible).map((person) => (
                  <li key={person.id}>
                    <label className="flex cursor-pointer items-start gap-3 rounded-xl p-2.5 hover:bg-muted">
                      <input type="checkbox" checked={chosen.has(person.id)} className="mt-1" onChange={(e) => {
                        const next = new Set(chosen);
                        if (e.target.checked) next.add(person.id); else next.delete(person.id);
                        select(next);
                      }} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium">{person.name}</span>
                        {person.email && <span className="block truncate text-xs text-muted-foreground">{person.email}</span>}
                        <span className="block text-xs text-text-secondary">
                          {person.lastActiveAt ? t("broadcast.lastActive", { date: date(person.lastActiveAt.slice(0, 10), "d MMM yyyy") }) : t("broadcast.never")}
                          {person.role === "vendor" && ` · ${t("broadcast.metrics", { posts: person.posts ?? 0, requests: person.requests ?? 0 })}`}
                        </span>
                      </span>
                    </label>
                  </li>
                ))}
              </ul>
              {matching.length > visible && (
                <Button type="button" variant="outline" size="sm" className="mt-2" onClick={() => setVisible((n) => n + 40)}>
                  {t("broadcast.more")}
                </Button>
              )}
            </div>
          )}
        </div>
        <div className="flex items-center justify-between gap-3 border-t border-border p-4">
          <span className="text-sm text-text-secondary">{t("broadcast.selected", { n: chosen.size })}</span>
          <Button type="button" variant="sun" className="h-10 px-4" onClick={() => onOpenChange(false)}>{t("broadcast.done")}</Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}
