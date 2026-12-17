"use client";

import { Copy, ExternalLink, Printer, UsersRound } from "lucide-react";
import { toast } from "sonner";
import { Section } from "@/components/panel";
import { Button } from "@/components/ui/button";
import { LinkButton } from "@/components/ui/link-button";
import { Switch } from "@/components/ui/switch";
import { updateInvitation } from "@/lib/data/actions";
import { background } from "@/lib/data/use-action";
import type { Invitation } from "@/lib/data/types";
import { useI18n } from "@/lib/i18n";
import { InvitationThumb } from "../thumb";
import { guestLink, shareText } from "./share-links";
import { routes } from "@/lib/routes";

export function SharePanel({ inv }: { inv: Invitation }) {
  const { t } = useI18n();
  const link = guestLink(inv);
  const text = shareText(inv, t);
  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      toast.success(t("invitations.linkCopied"));
    } catch {
      toast(link);
    }
  }
  const channels = [
    { label: "WhatsApp", href: `https://wa.me/?text=${encodeURIComponent(`${text} ${link}`)}` },
    { label: "Telegram", href: `https://t.me/share/url?url=${encodeURIComponent(link)}&text=${encodeURIComponent(text)}` },
    {
      label: "Email",
      href: `mailto:?subject=${encodeURIComponent(inv.names || t("nav.invitations"))}&body=${encodeURIComponent(`${text} ${link}`)}`,
    },
  ];
  const open = inv.openLink !== false;
  return (
    <div className="mx-auto grid w-full max-w-5xl gap-6 px-4 py-6 md:grid-cols-[240px_1fr] md:px-8">
      <InvitationThumb inv={inv} className="mx-auto w-full max-w-[200px] md:max-w-[240px]" />
      <div className="flex flex-col gap-6">
        {/* personal links first: each guest gets their own, and it opens only on that guest's phone */}
        <Section title={t("inv.personalLinks")}>
          <p className="text-sm text-text-secondary">{t("inv.personalLinksHint")}</p>
          <LinkButton href={routes.invitationStats(inv.id)} variant="sun" className="mt-4 h-11 px-5">
            <UsersRound />
            {t("inv.sendToGuests")}
          </LinkButton>
        </Section>
        <Section title={t("inv.shareLink")}>
          <label className="flex cursor-pointer items-start justify-between gap-4">
            <span>
              <span className="block text-sm font-medium">{t("inv.openLinkToggle")}</span>
              <span className="mt-1 block text-xs text-muted-foreground">{t(open ? "inv.openLinkOn" : "inv.openLinkOff")}</span>
            </span>
            <Switch checked={open} onCheckedChange={(v) => background(() => updateInvitation(inv.id, { openLink: v }))} />
          </label>
          {open && (
            <>
              <div className="mt-4 flex gap-2">
                <input
                  readOnly
                  value={link}
                  className="h-10 min-w-0 flex-1 rounded-full bg-foreground/[0.045] px-4 text-sm text-text-secondary"
                  onFocus={(e) => e.target.select()}
                />
                <Button className="h-10 px-4" onClick={copy}>
                  <Copy />
                  {t("invitations.copyLink")}
                </Button>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                {channels.map((c) => (
                  <a
                    key={c.label}
                    href={c.href}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex h-9 items-center rounded-full bg-foreground/[0.045] px-4 text-sm hover:bg-foreground/[0.08]"
                  >
                    {c.label}
                  </a>
                ))}
              </div>
            </>
          )}
        </Section>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" className="h-10 px-4" onClick={() => window.open(routes.publicInvitation(inv.id), "_blank")}>
            <ExternalLink />
            {t("inv.openPage")}
          </Button>
          <Button variant="outline" className="h-10 px-4" onClick={() => window.open(routes.printInvitation(inv.id), "_blank")}>
            <Printer />
            {t("inv.printPdf")}
          </Button>
        </div>
      </div>
    </div>
  );
}
