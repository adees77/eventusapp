"use client";

import { ChevronRight, Plus, UsersRound } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { CreateInvitationDialog } from "@/components/invitation/create-dialog";
import { StatsPanel } from "@/components/invitation/editor/stats-panel";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { BUCKET_COLOR, DonutLegend, Reveal, RsvpDonut, bucketSlices } from "@/components/invitation/rsvp-donut";
import { InvitationThumb } from "@/components/invitation/thumb";
import { PageHeader } from "@/components/panel";
import { Button } from "@/components/ui/button";
import { createInvitation } from "@/lib/data/actions";
import { draftFromTemplate, type InvitationTemplate } from "@/lib/data/invitation-templates";
import { useInvitationsSync, useMyInvitations, useNextEvent } from "@/lib/data/views/client";
import { track } from "@/lib/analytics";
import { useI18n } from "@/lib/i18n";
import { guestRows, invitationStats, RSVP_BUCKETS, type RsvpBucket } from "@/lib/invitations/design";
import { useAuth } from "@/lib/auth/store";
import { useActor } from "@/lib/session";
import { routes } from "@/lib/routes";
import { useAction } from "@/lib/data/use-action";

/** Sample answers for the empty state: shows what the ring will do once guests reply */
const EXAMPLE = { coming: 42, waiting: 18, declined: 6, draft: 9 } satisfies Record<RsvpBucket, number>;

/**
 * Nothing sent yet: a worked example instead of a blank ring — the ring filled with sample answers
 * (marked «Example»), what each colour means and the three steps to get real answers here.
 */
function InvitationsExample({ onCreate, guest }: { onCreate: () => void; guest: boolean }) {
  const { t, tn, num } = useI18n();
  const [picked, setPicked] = useState<string | null>(null);
  const slices = RSVP_BUCKETS.map((b) => ({ key: b, label: t(`inv.bucket_${b}`), value: EXAMPLE[b], color: BUCKET_COLOR[b] }));
  const total = Object.values(EXAMPLE).reduce((a, b) => a + b, 0);
  const steps = [t("inv.exStep1"), t("inv.exStep2"), t("inv.exStep3")];
  return (
    <div className="grid items-center gap-6 md:grid-cols-[260px_minmax(0,1fr)] md:gap-12">
      <div className="relative">
        <span className="absolute top-0 left-0 z-10 rounded-full bg-cream px-2.5 py-1 text-2xs font-medium text-text-secondary">{t("inv.exChip")}</span>
        <div className="opacity-90">
          <RsvpDonut slices={slices} selected={picked} onSelect={setPicked} center={{ value: num(total), label: tn("inv.guestsN", total) }} />
        </div>
      </div>
      <div className="min-w-0 max-md:text-center">
        <h2 className="display text-2xl md:text-[30px]">{t("inv.exTitle")}</h2>
        <p className="mt-2 max-w-md text-sm leading-relaxed text-text-secondary max-md:mx-auto">{t("inv.exText")}</p>
        <DonutLegend slices={slices} selected={picked} onSelect={setPicked} className="mt-4 max-w-md max-md:mx-auto max-md:text-left" />
        <ol className="mt-5 flex max-w-md flex-col gap-2 text-sm max-md:mx-auto max-md:text-left">
          {steps.map((s, i) => (
            <li key={s} className="flex items-start gap-3 rounded-2xl bg-background px-3.5 py-2.5">
              <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-ink text-[11px] text-white tabular-nums">{i + 1}</span>
              <span className="leading-snug">{s}</span>
            </li>
          ))}
        </ol>
        <Button variant="sun" className="mt-5 h-11 px-5" onClick={onCreate}>
          <Plus strokeWidth={2} />
          {t(guest ? "guest.createInvitation" : "inv.createTitle")}
        </Button>
      </div>
    </div>
  );
}

export default function InvitationsPage() {
  return (
    <Suspense>
      <Invitations />
    </Suspense>
  );
}

function Invitations() {
  const guest = !useAuth((s) => s.userId);
  return guest ? <GuestInvitations /> : <MyInvitations />;
}

function GuestInvitations() {
  const { t } = useI18n();
  const router = useRouter();
  return (
    <div className="container-app pt-8 pb-16 md:pt-12">
      <PageHeader title={t("invitations.title")} subtitle={t("guest.invitationAccess")} />
      <section className="mt-8 rounded-[28px] bg-card p-5 md:p-8">
        <InvitationsExample onCreate={() => router.push(routes.me)} guest />
      </section>
    </div>
  );
}

function MyInvitations() {
  const { t, tn, cl: locale, num } = useI18n();
  const actor = useActor();
  const router = useRouter();
  const params = useSearchParams();
  const { run, pending } = useAction();
  const [creating, setCreating] = useState(false);
  const [picked, setPicked] = useState<string | null>(null);
  const mine = useMyInvitations(actor.id);
  useInvitationsSync(actor.id);
  const event = useNextEvent(actor.id);
  const create = () => setCreating(true);

  if (actor.role !== "client") {
    return (
      <div className="mx-auto flex max-w-sm flex-1 flex-col items-center justify-center gap-3 px-4 py-24 text-center text-sm text-text-secondary">
        {t("vendor.onlyClients")}
      </div>
    );
  }

  async function start(tpl?: InvitationTemplate) {
    const inv = await run(() => createInvitation(draftFromTemplate(tpl, locale, event)));
    if (inv) {
      track("invitation_created", { from: tpl ? "template" : "scratch" });
      router.push(routes.invitation(inv.id));
    }
  }

  // every guest of every invitation, tagged with the invitation they belong to
  const rows = mine.flatMap((inv) => guestRows(inv).map((r) => ({ ...r, inv })));
  const slices = bucketSlices(rows, t);
  const persons = mine.reduce((s, inv) => s + invitationStats(inv).persons, 0);
  const people = picked ? rows.filter((r) => r.bucket === picked) : [];
  // guests and answers of one invitation (moved here from the editor): a sheet over the list
  const statsFor = mine.find((inv) => inv.id === params.get("stats"));

  return (
    <div className="container-app pt-8 pb-16 md:pt-12">
      <PageHeader
        title={t("invitations.title")}
        subtitle={t("inv.listHint")}
        action={
          <Button variant="sun" className="h-11 px-5" onClick={create}>
            <Plus strokeWidth={2} />
            {t("inv.create")}
          </Button>
        }
      />

      {/* answers across all invitations: one ring, tap a slice to see who */}
      <section className="mt-8 rounded-[28px] bg-card p-5 md:p-8">
        {rows.length ? (
          <>
            <div className="grid items-center gap-6 md:grid-cols-[260px_minmax(0,1fr)] md:gap-12">
              <RsvpDonut
                slices={slices}
                selected={picked}
                onSelect={setPicked}
                center={{ value: num(rows.length), label: tn("inv.guestsN", rows.length) }}
              />
              <div className="min-w-0">
                <h2 className="display text-2xl md:text-[28px]">{t("inv.answersTitle")}</h2>
                <p className="mt-1 text-sm text-text-secondary">{t("inv.personsComing", { n: num(persons) })}</p>
                <DonutLegend slices={slices} selected={picked} onSelect={setPicked} className="mt-5 max-w-md" />
                <p className="mt-3 text-xs text-muted-foreground">{t("inv.answersHint")}</p>
              </div>
            </div>
            <Reveal open={!!picked}>
              <ul className="mt-6 grid gap-1 sm:grid-cols-2 lg:grid-cols-3">
                {people.map((r) => (
                  <li key={`${r.inv.id}-${r.key}`}>
                    <Link
                      href={routes.invitationStats(r.inv.id)}
                      className="flex items-center gap-3 rounded-2xl bg-background px-4 py-3 transition-colors hover:bg-cream"
                    >
                      <span className="size-2 shrink-0 rounded-full" style={{ background: BUCKET_COLOR[r.bucket as RsvpBucket] }} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm">{r.name}</span>
                        <span className="block truncate text-xs text-muted-foreground">
                          {t("inv.inInvitation", { name: r.inv.names || t(`invitations.occasions.${r.inv.occasion}`) })}
                          {r.note && ` · «${r.note}»`}
                        </span>
                      </span>
                      {r.bucket !== "declined" && <span className="text-sm tabular-nums text-text-secondary">{r.persons}</span>}
                    </Link>
                  </li>
                ))}
              </ul>
            </Reveal>
          </>
        ) : (
          <InvitationsExample onCreate={create} guest={false} />
        )}
      </section>

      {mine.length > 0 && (
        <section className="mt-10">
          <h2 className="text-base font-medium">{t("invitations.mine")}</h2>
          <ul className="mt-4 grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 lg:grid-cols-5">
            <li>
              <button
                type="button"
                onClick={create}
                aria-label={t("inv.createTitle")}
                className="group flex aspect-[5/7] w-full flex-col items-center justify-center gap-3 rounded-xl bg-cream text-sm text-text-secondary transition-colors hover:text-foreground"
              >
                <span className="flex size-12 items-center justify-center rounded-full bg-card transition-transform duration-200 group-hover:scale-110 group-hover:text-primary">
                  <Plus className="size-5" strokeWidth={1.75} />
                </span>
                {t("inv.create")}
              </button>
            </li>
            {mine.map((inv) => {
              const s = invitationStats(inv);
              return (
                <li key={inv.id}>
                  <Link href={routes.invitation(inv.id)} className="group block">
                    <InvitationThumb inv={inv} className="transition-transform duration-200 group-hover:-translate-y-0.5" />
                    <p className="mt-3 flex items-center gap-1 truncate text-sm">
                      <span className="truncate">{inv.names || t(`invitations.occasions.${inv.occasion}`)}</span>
                      <ChevronRight className="size-3.5 shrink-0 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100" />
                    </p>
                  </Link>
                  <Link
                    href={routes.invitationStats(inv.id)}
                    scroll={false}
                    className="mt-1.5 inline-flex max-w-full items-center gap-1.5 rounded-full bg-foreground/[0.045] px-3 py-1 text-xs text-text-secondary tabular-nums transition-colors hover:bg-foreground/[0.08] hover:text-foreground"
                  >
                    <UsersRound className="size-3.5 shrink-0" />
                    <span className="truncate">{t("inv.cardStats", { sent: s.sent, coming: s.persons, waiting: s.waiting })}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <Sheet open={!!statsFor} onOpenChange={(o) => !o && router.replace(routes.invitations, { scroll: false })}>
        <SheetContent side="bottom" className="max-h-[92dvh] overflow-y-auto rounded-t-[28px]">
          <SheetTitle className="px-4 pt-5 md:px-8">
            {statsFor ? `${t("inv.guestsAndAnswers")} · ${statsFor.names || t(`invitations.occasions.${statsFor.occasion}`)}` : ""}
          </SheetTitle>
          {statsFor && <StatsPanel inv={statsFor} />}
        </SheetContent>
      </Sheet>

      <CreateInvitationDialog open={creating} onOpenChange={setCreating} onCreate={(tpl) => void start(tpl)} event={event} busy={pending} />
    </div>
  );
}
