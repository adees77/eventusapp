"use client";

import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { use, useEffect } from "react";
import { BroadcastPhotos } from "@/components/support/broadcast-photos";
import { ThreadView } from "@/components/support/thread-view";
import { Monogram } from "@/components/vendor/badges";
import { markSupportRead, replySupport } from "@/lib/data/actions";
import { background, useAction } from "@/lib/data/use-action";
import { useSupportInbox, useSupportThread } from "@/lib/data/views/support";
import { useI18n } from "@/lib/i18n";
import { routes } from "@/lib/routes";

/** One support chat in the panel: the user's messages and the team's answers. */
export default function AdminSupportThread({ params }: { params: Promise<{ userId: string }> }) {
  const { userId: raw } = use(params);
  const userId = decodeURIComponent(raw);
  const { t } = useI18n();
  const thread = useSupportThread(userId);
  const info = useSupportInbox().find((x) => x.userId === userId);
  const { run, pending } = useAction();
  const unread = thread.some((m) => !m.fromSupport && !m.readAt);
  useEffect(() => {
    if (unread) background(() => markSupportRead(userId));
  }, [unread, userId]);

  return (
    <div className="flex h-[calc(100dvh-56px-80px)] flex-col lg:h-[calc(100dvh-64px-48px)]">
      <div className="flex shrink-0 items-center gap-3">
        <Link href={routes.adminMessages} aria-label={t("common.back")} className="-ml-2 flex size-9 items-center justify-center rounded-full text-text-secondary hover:bg-foreground/[0.05]">
          <ArrowLeft className="size-[18px]" strokeWidth={1.6} />
        </Link>
        <Monogram name={info?.name ?? "—"} className="size-10 shrink-0" />
        <div className="min-w-0">
          <div className="truncate font-heading text-lg leading-tight">{info?.name ?? "—"}</div>
          <div className="truncate text-xs text-muted-foreground">
            {[info?.role && t(`roles.${info.role}`), info?.email].filter(Boolean).join(" · ")}
          </div>
        </div>
      </div>
      <ThreadView
        items={thread.map((m) => ({
          id: m.id, text: m.text, createdAt: m.createdAt, mine: m.fromSupport,
          author: m.broadcastId ? t("broadcast.title") : undefined,
          replyLabel: m.replyTo ? t("broadcast.replyTo") : undefined,
          photos: m.broadcastId && m.photoCount ? <BroadcastPhotos key={m.broadcastId} admin id={m.broadcastId} /> : undefined,
        }))}
        pending={pending}
        placeholder={t("acab.replyPlaceholder")}
        onSend={(text) => run(() => replySupport(userId, text))}
        empty={<p className="m-auto text-sm text-muted-foreground">{t("acab.messagesEmpty")}</p>}
      />
    </div>
  );
}
