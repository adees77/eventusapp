"use client";

import { ArrowLeft, RefreshCw } from "lucide-react";
import Link from "next/link";
import { use, useCallback, useEffect, useState } from "react";
import { BroadcastImages } from "@/components/support/broadcast-photos";
import { Empty, PageHeader, Stat, inputClass } from "@/components/panel";
import { Button } from "@/components/ui/button";
import { adminBroadcastRequest, type BroadcastDetail } from "@/lib/admin/broadcasts";
import { useI18n } from "@/lib/i18n";
import { routes } from "@/lib/routes";

export default function BroadcastStats({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { t, date } = useI18n();
  const [item, setItem] = useState<BroadcastDetail>();
  const [failed, setFailed] = useState(false);
  const [filter, setFilter] = useState("all");
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState(false);
  const [visible, setVisible] = useState(50);

  const load = useCallback(() => adminBroadcastRequest<{ broadcast: BroadcastDetail }>(`?id=${encodeURIComponent(id)}`), [id]);
  useEffect(() => {
    let active = true;
    const refresh = () => {
      void load().then(({ broadcast }) => {
        if (active) { setItem(broadcast); setFailed(false); }
      }).catch(() => { if (active) setFailed(true); });
    };
    refresh();
    const timer = setInterval(() => { if (document.visibilityState === "visible") refresh(); }, 15_000);
    return () => { active = false; clearInterval(timer); };
  }, [load]);

  async function refresh() {
    setBusy(true);
    try {
      setItem((await load()).broadcast);
      setFailed(false);
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  const replied = item?.recipients.filter((p) => p.repliedAt).length ?? 0;
  const read = item?.recipients.filter((p) => p.readAt).length ?? 0;
  const matching = item?.recipients.filter((person) => (filter === "all" || (filter === "replied") === !!person.repliedAt) &&
    `${person.name} ${person.email ?? ""}`.toLowerCase().includes(query.trim().toLowerCase())) ?? [];

  return (
    <div className="flex max-w-4xl flex-col gap-5">
      <Link href={routes.adminBroadcasts} className="inline-flex w-fit items-center gap-2 text-sm text-text-secondary hover:text-foreground">
        <ArrowLeft className="size-4" />{t("broadcast.history")}
      </Link>
      <PageHeader title={t("broadcast.report")} subtitle={item ? date(item.createdAt.slice(0, 10), "d MMM yyyy") : undefined}
        action={<Button type="button" variant="outline" className="h-9" pending={busy} onClick={() => void refresh()}><RefreshCw />{t("broadcast.refresh")}</Button>} />
      {failed && <p role="alert" className="text-sm text-destructive">{t("broadcast.error")}</p>}
      {!item ? (!failed && <Empty>{t("broadcast.loading")}</Empty>) : (
        <>
          <div className="rounded-3xl bg-card p-4">
            <BroadcastImages photos={item.photos} />
            <p className="break-words whitespace-pre-wrap text-sm leading-relaxed">{item.text}</p>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <Stat label={t("broadcast.statSent")} value={String(item.recipients.length)} />
            <Stat label={t("broadcast.statRead")} value={String(read)} />
            <Stat label={t("broadcast.statReplied")} value={String(replied)} />
            <Stat label={t("broadcast.statPending")} value={String(item.recipients.length - replied)} />
          </div>
          <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto]">
            <input value={query} onChange={(e) => { setQuery(e.target.value); setVisible(50); }} className={inputClass}
              placeholder={t("broadcast.search")} aria-label={t("broadcast.search")} />
            <select value={filter} onChange={(e) => { setFilter(e.target.value); setVisible(50); }} className={inputClass} aria-label={t("broadcast.status")}>
              <option value="all">{t("broadcast.allUsers")}</option>
              <option value="replied">{t("broadcast.statReplied")}</option>
              <option value="pending">{t("broadcast.statPending")}</option>
            </select>
          </div>
          {matching.length ? (
            <ul className="rounded-2xl bg-card">
              {matching.slice(0, visible).map((person) => (
                <li key={person.id} className="border-b border-border last:border-0">
                  <Link href={routes.adminSupportThread(person.id)} className="flex items-center justify-between gap-3 rounded-xl px-4 py-3 hover:bg-muted">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">{person.name}</p>
                      {person.email && <p className="truncate text-xs text-muted-foreground">{person.email}</p>}
                    </div>
                    <span className={person.repliedAt ? "shrink-0 text-xs text-success" : "shrink-0 text-xs text-text-secondary"}>
                      {person.repliedAt ? t("broadcast.statReplied") : t("broadcast.statPending")}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : <Empty>{t("broadcast.emptyAudience")}</Empty>}
          {matching.length > visible && <Button type="button" variant="outline" className="w-fit" onClick={() => setVisible((n) => n + 50)}>{t("broadcast.more")}</Button>}
        </>
      )}
    </div>
  );
}
