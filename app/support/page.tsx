"use client";

import { ChevronDown, Mail, MessageCircle, Phone } from "lucide-react";
import { usePlatformSettings } from "@/lib/data/views/catalog";
import { useI18n } from "@/lib/i18n";
import { useActor } from "@/lib/session";

const CLIENT_FAQ = ["book", "pay", "cancel", "invite"] as const;
const VENDOR_FAQ = ["verify", "fee", "payout", "assistant"] as const;

/** Support: contacts first (one tap to call, write in WhatsApp or by email), then short answers for the role. */
export default function SupportPage() {
  const { t } = useI18n();
  const actor = useActor();
  const settings = usePlatformSettings();
  const phone = settings.supportPhone?.trim() ?? "";
  const email = settings.supportEmail?.trim() ?? "";
  const digits = phone.replace(/\D/g, "");
  const faq = actor.role === "vendor" ? VENDOR_FAQ : CLIENT_FAQ;
  const contacts = [
    digits && { href: `https://wa.me/${digits}`, icon: MessageCircle, label: t("support.whatsapp"), value: phone, sun: true },
    digits && { href: `tel:+${digits}`, icon: Phone, label: t("support.call"), value: phone },
    email && { href: `mailto:${email}`, icon: Mail, label: t("support.email"), value: email },
  ].filter(Boolean) as { href: string; icon: typeof Phone; label: string; value: string; sun?: boolean }[];

  return (
    <div className="container-app max-w-2xl py-8 pb-tabbar">
      <h1 className="display text-3xl">{t("support.title")}</h1>
      <p className="mt-2 text-text-secondary">{t("support.lead")}</p>

      <div className="mt-6 grid gap-3 sm:grid-cols-3">
        {contacts.map((c) => (
          <a
            key={c.href}
            href={c.href}
            target={c.href.startsWith("http") ? "_blank" : undefined}
            rel="noreferrer"
            className={
              c.sun
                ? "flex flex-col gap-2 rounded-3xl bg-sun p-4 text-ink transition-transform active:scale-[0.98]"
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
