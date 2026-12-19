"use client";

import { ChevronDown, Mail, MessageCircle } from "lucide-react";
import Link from "next/link";
import { usePlatformSettings } from "@/lib/data/views/catalog";
import { useI18n } from "@/lib/i18n";
import { useActor } from "@/lib/session";
import { routes } from "@/lib/routes";
import { useSupportSync, useSupportUnread } from "@/lib/data/views/support";

const CLIENT_FAQ = ["book", "pay", "cancel", "invite"] as const;
const VENDOR_FAQ = ["verify", "fee", "payout", "assistant"] as const;

/** Support: a chat with the team (answered from the admin panel) and email, then short answers for the role. */
export default function SupportPage() {
  const { t } = useI18n();
  const actor = useActor();
  const settings = usePlatformSettings();
  const email = settings.supportEmail?.trim() ?? "";
  const faq = actor.role === "vendor" ? VENDOR_FAQ : CLIENT_FAQ;
  useSupportSync(actor.id, false);
  const unread = useSupportUnread(actor.id);
  const contacts = [
    email && { href: `mailto:${email}`, icon: Mail, label: t("support.email"), value: email, sun: true },
  ].filter(Boolean) as { href: string; icon: typeof Mail; label: string; value: string; sun?: boolean }[];

  return (
    <div className="container-app max-w-2xl py-8 pb-tabbar">
      <h1 className="display text-3xl">{t("support.title")}</h1>
      <p className="mt-2 text-text-secondary">{t("support.lead")}</p>

      <div className="mt-6 grid gap-3 sm:grid-cols-2">
        <Link href={routes.supportChat} className="relative flex flex-col gap-2 rounded-3xl bg-ink p-4 text-white transition-transform active:scale-[0.98]">
          <MessageCircle className="size-5 text-sun" strokeWidth={1.75} />
          <span className="text-sm font-medium">{t("support.chat")}</span>
          <span className="text-xs text-white/70">{t("support.chatHint")}</span>
          {unread > 0 && (
            <span className="absolute top-4 right-4 flex h-5 min-w-5 items-center justify-center rounded-full bg-sun px-1.5 text-xs font-medium text-ink tabular-nums">
              {unread}
            </span>
          )}
        </Link>
        {contacts.map((c) => (
          <a
            key={c.href}
            href={c.href}
            target={c.href.startsWith("http") ? "_blank" : undefined}
            rel="noreferrer"
            className={
              c.sun
                ? "flex flex-col gap-2 rounded-3xl bg-card p-4 transition-transform active:scale-[0.98]"
                : "flex flex-col gap-2 rounded-3xl bg-card p-4 transition-transform active:scale-[0.98]"
            }
          >
            <c.icon className="size-5" strokeWidth={1.75} />
            <span className="text-sm font-medium">{c.label}</span>
            <span className="truncate text-xs opacity-70">{c.value}</span>
          </a>
        ))}
      </div>
      <p className="mt-3 text-xs text-muted-foreground">{t("support.hours")}</p>

      <h2 className="mt-10 font-heading text-xl font-semibold">{t("support.faq")}</h2>
      <div className="mt-4 space-y-2">
        {faq.map((k) => (
          <details key={k} className="group rounded-3xl bg-card px-5 py-4">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-sm font-medium">
              {t(`support.q.${k}` as never)}
              <ChevronDown className="size-4 shrink-0 transition-transform group-open:rotate-180" />
            </summary>
            <p className="mt-3 text-sm text-text-secondary">{t(`support.a.${k}` as never)}</p>
          </details>
        ))}
      </div>
    </div>
  );
}
