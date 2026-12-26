"use client";

import { differenceInCalendarDays, parseISO } from "date-fns";
import Link from "next/link";
import { CabinetRoleButton } from "@/components/cabinet/cabinet-role-button";
import { ClientEvents } from "@/components/cabinet/client-events";
import { useRouter } from "next/navigation";
import { ClientBookingList } from "@/components/booking/client-booking-list";
import { Masonry, PostCard } from "@/components/feed/post-card";
import { Kpi } from "@/components/layout/cabinet-shell";
import { Section } from "@/components/panel";
import { CITIES } from "@/lib/data/seed/catalog";
import { useClientOverview } from "@/lib/data/views/client";
import { useI18n } from "@/lib/i18n";
import { useActor } from "@/lib/session";
import { routes } from "@/lib/routes";

export default function ClientOverview() {
  const { t, tn, l, money, date } = useI18n();
  const actor = useActor();
  const router = useRouter();
  const today = new Date().toISOString().slice(0, 10);
  const {
    user,
    event,
    active,
    money: money_,
    booked,
    invitation: inv,
    invitationStats: stats,
    missingCategory: missing,
    missingCategoryName,
    ideas,
  } = useClientOverview(actor);
  const done = event ? event.checklist.filter((c) => c.done).length : 0;
  const days = event ? differenceInCalendarDays(parseISO(event.date), new Date()) : 0;


  return (
    <div className="flex flex-col gap-6">
      <header className="surface-ink relative overflow-hidden rounded-[28px] p-6 md:p-8">
        <div className="flex flex-wrap items-start justify-between gap-x-5 gap-y-3">
          <div className="min-w-0">
            <p className="text-sm text-white/60">{t("cabinet.hello", { name: user?.name?.split(" ")[0] || t("roles.client") })}</p>
            <h1 className="display mt-2 text-[32px] md:text-5xl">{event ? event.title : t("cabinet.overview")}</h1>
            {event && (
              <p className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-white/70 tabular-nums">
                {date(event.date, "d MMMM yyyy")} · {l(CITIES[event.city])} · {tn("common.guests", event.guests)}
                {days >= 0 && (
                  <span className="rounded-full bg-sun px-3 py-1 text-xs font-medium text-sun-foreground">{tn("dashboard.daysLeft", days)}</span>
                )}
              </p>
            )}
          </div>
          <CabinetRoleButton role="client" dark />
        </div>
      </header>

      {event && (
        <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
          <Kpi
            label={t("dashboard.booked")}
            value={money(booked)}
            href={routes.bookings}
            note={event.budget ? `${Math.round((booked / event.budget) * 100)}% ${t("common.of")} ${money(event.budget)}` : undefined}
          />
          <Kpi label={t("cabinet.frozen")} value={money(money_.held)} note={t("cabinet.frozenNote")} tone="primary" href={routes.payments} />
          <Kpi
            label={t("dashboard.checklist")}
            value={`${done} / ${event.checklist.length}`}
            note={t("cabinet.checklistNote")}
            href={routes.events}
          />
          <Kpi
            label={t("cabinet.rsvpComing")}
            value={stats ? String(stats.persons) : "—"}
            note={stats ? tn("cabinet.rsvpOf", stats.guests) : t("cabinet.noInvitation")}
            tone="gold"
            href={inv ? routes.invitation(inv.id) : routes.invitations}
          />
        </div>
      )}

      <ClientEvents />

      <Section
        title={t("cabinet.upcoming")}
        action={
          <Link href={routes.bookings} className="text-sm text-primary hover:underline">
            {t("cabinet.all")}
          </Link>
        }
      >
        <ClientBookingList rows={active.filter((r) => r.booking.date >= today).slice(0, 4)} />
      </Section>

      {ideas.length > 0 && missing && (
        <section>
          <div className="mb-4 flex items-end justify-between gap-3">
            <h2 className="text-base font-medium">
              {t("cabinet.ideasFor", { what: l(missingCategoryName) })}
            </h2>
            <Link href={routes.feedWith({ category: missing })} className="text-sm text-primary hover:underline">
              {t("cabinet.all")}
            </Link>
          </div>
          <Masonry className="2xl:grid-cols-4">
            {ideas.map((it) => (
              <PostCard key={it.post.id} item={it} onOpen={(id) => router.push(routes.feedWith({ post: id, category: missing }))} />
            ))}
          </Masonry>
        </section>
      )}
    </div>
  );
}
