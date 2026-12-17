"use client";

import { Globe, MessageCircle, Send } from "lucide-react";
import type { SocialKind, Vendor } from "@/lib/data/types";
import { SOCIAL_KINDS } from "@/lib/data/types";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";

type IconProps = { className?: string };
const stroke = { fill: "none", stroke: "currentColor", strokeWidth: 1.75, strokeLinecap: "round", strokeLinejoin: "round" } as const;

/** Plain line glyphs in the lucide style (lucide has no brand icons) */
const ICONS: Record<SocialKind, (p: IconProps) => React.ReactNode> = {
  instagram: ({ className }) => (
    <svg viewBox="0 0 24 24" className={className} aria-hidden>
      <rect x="3" y="3" width="18" height="18" rx="5" {...stroke} />
      <circle cx="12" cy="12" r="4" {...stroke} />
      <circle cx="17.3" cy="6.7" r="0.9" fill="currentColor" />
    </svg>
  ),
  telegram: ({ className }) => <Send className={className} strokeWidth={1.75} aria-hidden />,
  whatsapp: ({ className }) => <MessageCircle className={className} strokeWidth={1.75} aria-hidden />,
  tiktok: ({ className }) => (
    <svg viewBox="0 0 24 24" className={className} aria-hidden>
      <path d="M14 3v11.5a3.5 3.5 0 1 1-3.5-3.5" {...stroke} />
      <path d="M14 3c.4 2.6 2.2 4.4 5 4.7" {...stroke} />
    </svg>
  ),
  youtube: ({ className }) => (
    <svg viewBox="0 0 24 24" className={className} aria-hidden>
      <rect x="2.5" y="5.5" width="19" height="13" rx="4" {...stroke} />
      <path d="M10.2 9.3v5.4l4.6-2.7z" fill="currentColor" />
    </svg>
  ),
  facebook: ({ className }) => (
    <svg viewBox="0 0 24 24" className={className} aria-hidden>
      <path d="M14.5 21v-7.5h2.7l.4-3.1h-3.1V8.5c0-.9.3-1.5 1.6-1.5h1.6V4.2c-.3 0-1.3-.1-2.4-.1-2.4 0-4 1.4-4 4.1v2.3H8.6v3.1h2.7V21" {...stroke} />
    </svg>
  ),
  website: ({ className }) => <Globe className={className} strokeWidth={1.75} aria-hidden />,
};

export const SOCIAL_LABEL: Record<SocialKind, string> = {
  instagram: "Instagram",
  telegram: "Telegram",
  whatsapp: "WhatsApp",
  tiktok: "TikTok",
  youtube: "YouTube",
  facebook: "Facebook",
  website: "",
};

export function SocialIcon({ kind, className }: { kind: SocialKind; className?: string }) {
  return ICONS[kind]({ className });
}

/** The vendor's other networks as a slim row of round icons under the bio */
export function SocialLinks({ vendor, className }: { vendor: Vendor; className?: string }) {
  const { t } = useI18n();
  const links = SOCIAL_KINDS.flatMap((k) => {
    const url = vendor.socials?.[k] ?? (k === "instagram" && vendor.instagram ? `https://instagram.com/${vendor.instagram.replace(/^@/, "")}` : "");
    return url ? [{ k, url }] : [];
  });
  if (!links.length) return null;
  return (
    <div className={cn("flex flex-wrap gap-1.5", className)}>
      {links.map(({ k, url }) => (
        <a
          key={k}
          href={url}
          target="_blank"
          rel="noopener noreferrer nofollow"
          title={SOCIAL_LABEL[k] || t("profile.website")}
          aria-label={SOCIAL_LABEL[k] || t("profile.website")}
          className="flex size-9 items-center justify-center rounded-full bg-foreground/[0.05] text-foreground transition-colors hover:bg-foreground/[0.1]"
        >
          <SocialIcon kind={k} className="size-4" />
        </a>
      ))}
    </div>
  );
}
