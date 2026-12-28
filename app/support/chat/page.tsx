"use client";

import { ArrowLeft, X } from "lucide-react";
import Link from "next/link";
import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { LogoMark } from "@/components/brand/logo";
import { BroadcastPhotos } from "@/components/support/broadcast-photos";
import { ThreadView } from "@/components/support/thread-view";
import { markSupportRead, sendSupportMessage } from "@/lib/data/actions";
import { background, useAction } from "@/lib/data/use-action";
import { useSupportSync, useSupportThread } from "@/lib/data/views/support";
import { useI18n } from "@/lib/i18n";
import { routes } from "@/lib/routes";
import { useActor } from "@/lib/session";

/** The user's chat with the support team: answers come from the admin panel. */
export default function SupportChatPage() {
  return <Suspense><SupportChat /></Suspense>;
}

function SupportChat() {
  const { t } = useI18n();
  const actor = useActor();
  const thread = useSupportThread(actor.id);
  const { run, pending } = useAction();
  const requested = useSearchParams().get("reply");
  const [choice, setChoice] = useState<{ request: string | null; id: string | null }>();
  const latest = thread.at(-1);
  const destination = choice?.request === requested ? choice.id : requested ?? (latest?.broadcastId ? latest.id : undefined);
  const replyTo = thread.find((m) => m.id === destination && m.broadcastId)?.id;
  useSupportSync(actor.id, true);
  const unread = thread.some((m) => m.fromSupport && !m.readAt);
  useEffect(() => {
    if (unread) background(() => markSupportRead());
  }, [unread]);

  return (
    <div className="container-app flex h-[calc(100dvh-56px-80px)] max-w-2xl flex-col pt-4 pb-3 lg:h-[calc(100dvh-64px)] lg:pb-6">
      <div className="flex shrink-0 items-center gap-3">
        <Link href={routes.support} aria-label={t("common.back")} className="-ml-2 flex size-9 items-center justify-center rounded-full text-text-secondary hover:bg-foreground/[0.05]">
          <ArrowLeft className="size-[18px]" strokeWidth={1.6} />
        </Link>
        <span className="flex size-10 items-center justify-center rounded-full bg-card">
          <LogoMark className="h-3.5 w-auto" />
        </span>
        <div className="min-w-0">
          <div className="font-heading text-lg leading-tight">{t("support.chatTitle")}</div>
          <div className="text-xs text-muted-foreground">{t("support.hours")}</div>
        </div>
      </div>
      <ThreadView
        items={thread.map((m) => ({
          id: m.id, text: m.text, createdAt: m.createdAt, mine: !m.fromSupport, brand: m.fromSupport,
          replyLabel: m.replyTo ? t("broadcast.replyTo") : undefined,
          photos: m.photoCount ? <BroadcastPhotos key={m.id} id={m.id} /> : undefined,
          onReply: m.broadcastId ? () => setChoice({ request: requested, id: m.id }) : undefined,
        }))}
        pending={pending}
        onSend={(text) => run(() => sendSupportMessage(text, replyTo), { onSuccess: () => setChoice({ request: requested, id: null }) })}
        aboveInput={replyTo && (
          <div className="mb-2 flex items-center justify-between rounded-xl bg-muted px-3 py-1.5 text-sm">
            {t("broadcast.replyTo")}
            <button type="button" onClick={() => setChoice({ request: requested, id: null })} className="grid size-8 place-items-center rounded-full hover:bg-card" aria-label={t("common.cancel")}>
              <X className="size-4" />
            </button>
          </div>
        )}
        empty={
          <div className="m-auto max-w-sm px-4 text-center">
            <p className="font-heading text-lg">{t("support.chatEmptyTitle")}</p>
            <p className="mt-1 text-sm text-text-secondary">{t("support.chatEmpty")}</p>
          </div>
        }
      />
    </div>
  );
}
