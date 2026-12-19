"use client";

import { ArrowLeft } from "lucide-react";
import { useRouter } from "next/navigation";
import { use } from "react";
import { ThreadView } from "@/components/support/thread-view";
import { useAdminChat, useAdminChatSync } from "@/lib/data/views/support";
import { useI18n } from "@/lib/i18n";

/**
 * A client↔vendor chat as the panel reads it (a dispute, a booking): read-only, inside the panel,
 * so the admin never lands on the client app.
 */
export default function AdminChat({ params }: { params: Promise<{ id: string }> }) {
  const { id: raw } = use(params);
  const id = decodeURIComponent(raw);
  const { t } = useI18n();
  const router = useRouter();
  const chat = useAdminChat(id);
  useAdminChatSync(id);
  const items = chat.messages.map((m) => ({
    id: m.id,
    text: m.text,
    createdAt: m.createdAt,
    system: m.system,
    // the client on the right, the vendor (and its assistant) on the left
    mine: m.senderId === chat.clientId,
    author: `${m.author}${m.ai ? ` · ${t("acab.aiAssistant")}` : ""}`,
  }));

  return (
    <div className="flex h-[calc(100dvh-56px-80px)] flex-col lg:h-[calc(100dvh-64px-48px)]">
      <div className="flex shrink-0 items-center gap-3">
        <button type="button" onClick={() => router.back()} aria-label={t("common.back")} className="-ml-2 flex size-9 items-center justify-center rounded-full text-text-secondary hover:bg-foreground/[0.05]">
          <ArrowLeft className="size-[18px]" strokeWidth={1.6} />
        </button>
        <div className="min-w-0">
          <div className="truncate font-heading text-lg leading-tight">{chat.vendorName} ↔ {chat.clientName}</div>
          <div className="text-xs text-muted-foreground">{t("acab.readOnlyChat")}</div>
        </div>
      </div>
      <ThreadView items={items} empty={<p className="m-auto text-sm text-muted-foreground">{t("acab.chatEmpty")}</p>} />
    </div>
  );
}
