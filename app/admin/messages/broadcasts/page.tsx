"use client";

import { ArrowLeft, Pencil } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Empty, PageHeader } from "@/components/panel";
import { LinkButton } from "@/components/ui/link-button";
import { adminBroadcastRequest, type BroadcastSummary } from "@/lib/admin/broadcasts";
import { useI18n } from "@/lib/i18n";
import { routes } from "@/lib/routes";

export default function BroadcastHistory() {
  const { t, date } = useI18n();
  const [rows, setRows] = useState<BroadcastSummary[]>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let active = true;
    void adminBroadcastRequest<{ broadcasts: BroadcastSummary[] }>().then(({ broadcasts }) => {
      if (active) setRows(broadcasts);
    }).catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, []);

  return (
    <div className="flex max-w-4xl flex-col gap-5">
      <Link href={routes.adminMessages} className="inline-flex w-fit items-center gap-2 text-sm text-text-secondary hover:text-foreground">
        <ArrowLeft className="size-4" />{t("acab.messages")}
      </Link>
      <PageHeader title={t("broadcast.history")} action={
        <LinkButton href={routes.adminBroadcastNew} variant="sun" className="h-10 px-3"><Pencil />{t("broadcast.new")}</LinkButton>
      } />
      {failed ? <Empty>{t("broadcast.error")}</Empty> : rows ? (
        rows.length ? <ul className="grid gap-2">
          {rows.map((item) => (
            <li key={item.id}>
              <Link href={routes.adminBroadcast(item.id)} className="block rounded-2xl bg-card p-4 hover:bg-muted">
                <p className="line-clamp-2 text-sm font-medium">{item.text}</p>
                <p className="mt-2 text-xs text-text-secondary">
                  {date(item.createdAt.slice(0, 10), "d MMM yyyy")} · {t("broadcast.sent", { n: item.sent })} · {t("broadcast.repliedCount", { n: item.replied })}
                </p>
              </Link>
            </li>
          ))}
        </ul> : <Empty>{t("broadcast.emptyHistory")}</Empty>
      ) : <Empty>{t("broadcast.loading")}</Empty>}
    </div>
  );
}
