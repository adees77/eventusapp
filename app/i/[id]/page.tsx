"use client";

import { LockKeyhole } from "lucide-react";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { Suspense, useEffect } from "react";
import { LogoMark } from "@/components/brand/logo";
import { GuestEnvelope } from "@/components/invitation/page/guest-envelope";
import { InvitationPage, themeVars } from "@/components/invitation/page/invitation-page";
import { recordInvitationView } from "@/lib/data/actions";
import { usePublicInvitation } from "@/lib/data/views/client";
import { useI18n } from "@/lib/i18n";
import { background } from "@/lib/data/use-action";
import { brand } from "@/config/brand";

/** Public guest page: the invitation as a standalone web page. No app navigation. */
export default function GuestInvitationPage() {
  return (
    <Suspense>
      <Guest />
    </Suspense>
  );
}

function Guest() {
  const { id } = useParams<{ id: string }>();
  const params = useSearchParams();
  const { t } = useI18n();
  const guestId = params.get("g") ?? undefined;
  const { inv, loading, blocked } = usePublicInvitation(id, guestId);
  const guest = inv?.guests.find((g) => g.id === guestId);
  const found = !!inv;

  // one view per tab session; personal links also mark the guest as "opened"
  useEffect(() => {
    if (!found) return;
    const key = `eventus-view-${id}-${guestId ?? ""}`;
    try {
      if (sessionStorage.getItem(key)) return;
      sessionStorage.setItem(key, "1");
    } catch {
      /* storage blocked: still count */
    }
    background(() => recordInvitationView(id, guestId));
  }, [found, id, guestId]);

  useEffect(() => {
    if (!found || params.get("print") !== "1") return;
    const timer = setTimeout(() => window.print(), 800);
    return () => clearTimeout(timer);
  }, [found, params]);

  if (loading) return <div className="m-auto py-24" role="status" aria-busy="true" />;

  // a personal invitation opened by someone else (a forwarded link), or the common link switched off
  if (blocked) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-3 px-6 text-center" style={{ background: blocked.theme?.bg, color: blocked.theme?.ink }}>
        <LockKeyhole className="size-7 opacity-60" strokeWidth={1.5} />
        <p className="mt-2 max-w-sm font-serif text-3xl">{t("inv.personalTitle")}</p>
        <p className="max-w-sm text-sm opacity-70">{t(blocked.blocked === "locked" ? "inv.lockedHint" : "inv.privateHint")}</p>
        <Link href="/" className="mt-8 opacity-50 transition-opacity hover:opacity-100" aria-label={brand.name}>
          <LogoMark className="h-4 w-auto" />
        </Link>
      </div>
    );
  }

  if (!inv) {
    return (
      <div className="m-auto flex max-w-sm flex-col items-center gap-3 px-4 py-24 text-center">
        <LogoMark className="h-6 w-auto opacity-70" />
        <p className="mt-4 font-serif text-2xl">{t("invitations.notFound")}</p>
        <p className="text-sm text-text-secondary">{t("invitations.notFoundHint")}</p>
      </div>
    );
  }

  const recipient = guest ? { id: guest.id, name: guest.name.split(" ")[0] } : null;
  const cover = inv.design.blocks.find((block) => block.type === "cover" && !block.style.hidden);
  const title = cover?.props.title?.trim() || inv.names || inv.heading;
  return (
    <GuestEnvelope key={`${id}:${guestId ?? ""}`} title={title} recipient={recipient?.name}
      wedding={inv.occasion === "wedding"} print={params.get("print") === "1"} style={themeVars(inv.design.theme)}>
      <main className="mx-auto w-full max-w-[720px]">
        <InvitationPage data={inv} mode="live" guest={recipient} />
      </main>
      <footer
        className="mx-auto flex w-full max-w-[720px] flex-col items-center gap-2 px-6 pt-6 pb-10 print:hidden"
        style={{ color: inv.design.theme.muted }}
      >
        <Link href="/" className="opacity-60 transition-opacity hover:opacity-100" aria-label={brand.name}>
          <LogoMark className="h-4 w-auto" />
        </Link>
        <span className="text-2xs">{t("inv.madeWith")}</span>
      </footer>
    </GuestEnvelope>
  );
}
