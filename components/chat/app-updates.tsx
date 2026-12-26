"use client";

import Link from "next/link";
import { Bell, ChevronDown, Check } from "lucide-react";
import { useAppUpdates } from "@/lib/data/views/messaging";
import { markNotificationsRead } from "@/lib/data/actions/notifications";
import { useI18n } from "@/lib/i18n";
import { routes } from "@/lib/routes";
import { useActor } from "@/lib/session";

export function AppUpdates() {
  const actor = useActor();
  const { t, l } = useI18n();
  const items = useAppUpdates(actor.id);
  if (!items.length) return null;
  const unread = items.filter((item) => !item.read);

  return (
    <details className="group mx-auto mt-2 w-full max-w-3xl shrink-0 rounded-2xl bg-card px-4 py-2 text-sm" open={unread.length > 0 || undefined}>
      <summary className="flex cursor-pointer list-none items-center gap-2 font-medium">
        <Bell className="size-4 text-primary" />
        {t("appUpdate.title")}
        <ChevronDown className="ml-auto size-4 group-open:rotate-180" />
      </summary>
      <div className="mt-2 max-h-36 space-y-2 overflow-y-auto">
        {items.map((item) => <div key={item.id} className="rounded-lg bg-muted/60 p-2 text-text-secondary">{l(item.text)}</div>)}
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-4 text-xs text-primary">
        <Link href={routes.install} className="hover:underline">{t("install.title")}</Link>
        {unread.length > 0 && <button type="button" className="inline-flex items-center gap-1 hover:underline" onClick={() => void markNotificationsRead(unread.map((n) => n.id))}><Check className="size-3" />{t("appUpdate.read")}</button>}
      </div>
    </details>
  );
}
