"use client";

import { LinkButton } from "@/components/ui/link-button";
import { useT } from "@/lib/i18n";
import { routes } from "@/lib/routes";

export function GuestAccess({ message }: { message: "guest.assistantAccess" | "guest.messagesAccess" }) {
  const t = useT();
  return (
    <div className="flex flex-col items-center gap-3 text-center">
      <p className="text-sm text-text-secondary">{t(message)}</p>
      <LinkButton href={routes.me} variant="sun" className="h-10 px-5">
        {t("nav.profile")}
      </LinkButton>
    </div>
  );
}
