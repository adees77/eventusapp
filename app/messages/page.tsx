"use client";

import { MessageCircle } from "lucide-react";
import { GuestAccess } from "@/components/layout/guest-access";
import { useAuth } from "@/lib/auth/store";
import { ConversationList } from "@/components/messages/conversation-list";
import { useI18n } from "@/lib/i18n";

export default function MessagesPage() {
  const { t } = useI18n();
  const userId = useAuth((s) => s.userId);
  if (!userId) {
    return (
      <div className="flex flex-1 flex-col">
        <h1 className="display px-4 pt-6 text-[32px] lg:sr-only">{t("messages.title")}</h1>
        <div className="m-auto flex flex-col items-center gap-3 px-5 py-8">
          <MessageCircle aria-hidden className="size-6 text-muted-foreground" strokeWidth={1.5} />
          <GuestAccess message="guest.messagesAccess" />
        </div>
      </div>
    );
  }
  return (
    <>
      <div className="flex-1 overflow-y-auto lg:hidden">
        <h1 className="px-4 pt-6 pb-2 font-heading tracking-[-0.025em] text-[32px] leading-tight font-normal md:text-4xl">{t("messages.title")}</h1>
        <ConversationList />
      </div>
      <div className="hidden flex-1 flex-col items-center justify-center gap-3 text-sm text-muted-foreground lg:flex">
        <MessageCircle className="size-6" strokeWidth={1.5} />
        {t("messages.selectChat")}
      </div>
    </>
  );
}
