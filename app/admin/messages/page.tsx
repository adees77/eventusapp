"use client";

import Link from "next/link";
import { Empty, PageHeader } from "@/components/panel";
import { Monogram } from "@/components/vendor/badges";
import { useSupportInbox } from "@/lib/data/views/support";
import { useI18n } from "@/lib/i18n";
import { routes } from "@/lib/routes";
import { cn } from "@/lib/utils";

/** The panel's «Сообщения»: every support chat with clients and vendors, the newest first. */
export default function AdminMessages() {
  const { t, date } = useI18n();
  const threads = useSupportInbox();
  const waiting = threads.filter((x) => x.unread > 0).length;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={t("acab.messages")} subtitle={waiting ? t("acab.messagesWaiting", { n: waiting }) : t("acab.messagesHint")} />
      {threads.length === 0 ? (
        <Empty>{t("acab.messagesEmpty")}</Empty>
      ) : (
        <ul className="flex flex-col gap-1.5">
          {threads.map((th) => (
            <li key={th.userId}>
              <Link
                href={routes.adminSupportThread(th.userId)}
                className={cn(
                  "flex items-center gap-3 rounded-2xl px-3.5 py-3 transition-colors hover:bg-foreground/[0.07]",
                  th.unread ? "bg-card" : "bg-foreground/[0.035]",
                )}
              >
                <Monogram name={th.name} className="size-10 shrink-0" />
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline gap-2">
                    <span className={cn("truncate text-sm", th.unread && "font-medium")}>{th.name}</span>
                    {th.role && <span className="shrink-0 text-xs text-muted-foreground">{t(`roles.${th.role}`)}</span>}
                    <span className="ml-auto shrink-0 text-xs text-muted-foreground tabular-nums">{date(th.last.createdAt.slice(0, 10), "d MMM")}</span>
                  </div>
                  <div className="mt-0.5 flex items-center gap-2">
                    <span className="truncate text-sm text-text-secondary">
                      {th.last.fromSupport ? `${t("acab.you")}: ` : ""}
                      {th.last.text}
                    </span>
                    {th.unread > 0 && (
                      <span className="ml-auto flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-ink px-1.5 text-xs text-sun tabular-nums">
                        {th.unread}
                      </span>
                    )}
                  </div>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
