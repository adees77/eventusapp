"use client";

import { eachWeekOfInterval, endOfWeek, format, subWeeks } from "date-fns";
import { Check } from "lucide-react";
import Link from "next/link";
import { BarChart, LineChart } from "@/components/charts/charts";
import { Kpi } from "@/components/layout/cabinet-shell";
import { PageHeader, Section } from "@/components/panel";
import { useMyVendor } from "@/components/vendor-panel/use-my-vendor";
import { VendorCalendar } from "@/components/vendor-panel/calendar";
import { VendorBookingList } from "@/components/vendor-panel/vendor-booking-list";
import { specsProgress } from "@/lib/data/specs";
import { useVendorOverview } from "@/lib/data/views/vendor";
import { VoiceOrb } from "@/components/chat/voice-orb";
import { INTL_LOCALE, useI18n } from "@/lib/i18n";
import { routes } from "@/lib/routes";

export default function VendorOverview() {
  const { t, tn, num, money, date, locale } = useI18n();
  const vendor = useMyVendor();
  const { bookings: rows, balance: bal, views, postsCount, likes, ordersDone, activeOffers: offersCount, hasBlocks, assistant } =
    useVendorOverview(vendor.id);
  const today = new Date();
  const todayIso = today.toISOString().slice(0, 10);
  const liveRows = rows.filter((r) => r.booking.status !== "cancelled");
  const live = liveRows.map((r) => r.booking);
  const conversion = views ? (live.length / views) * 100 : 0;

  // gross bookings value per week, last 12 weeks (by creation date)
  const weeks = eachWeekOfInterval({ start: subWeeks(today, 11), end: today }, { weekStartsOn: 1 });
  const weekly = weeks.map((w) => {
    const end = endOfWeek(w, { weekStartsOn: 1 });
    const sum = live.filter((b) => new Date(b.createdAt) >= w && new Date(b.createdAt) <= end).reduce((s, b) => s + b.total, 0);
    return {
      label: format(w, "d.MM"),
      value: sum,
      hint: `${date(format(w, "yyyy-MM-dd"), "d MMM")} — ${date(format(end, "yyyy-MM-dd"), "d MMM")}`,
    };
  });
  // demand by weekday of the event date
  const weekdays = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(2024, 0, 1 + i); // Monday-first
    return {
      label: new Intl.DateTimeFormat(INTL_LOCALE[locale], { weekday: "short" }).format(d),
      value: live.filter((b) => (new Date(b.date).getDay() + 6) % 7 === i).length,
    };
  });

  const setup = [
    {
      done: specsProgress(vendor.category, vendor.specs) >= 0.6,
      text: t("vcab.setupDetails", { p: Math.round(specsProgress(vendor.category, vendor.specs) * 100) }),
      href: routes.vendorDetails,
    },
    { done: offersCount > 0, text: t("vcab.setupOffer"), href: routes.createService },
    { done: postsCount >= 3, text: t("vcab.setupPosts", { n: postsCount }), href: routes.createPost },
    { done: !!vendor.description.ru || !!vendor.description.en, text: t("vcab.setupAbout"), href: routes.vendorProfile },
    {
      done: hasBlocks,
      text: t("vcab.setupCalendar"),
      href: routes.vendorCalendar,
    },
    { done: vendor.verified, text: t("vcab.setupVerify"), href: routes.vendorProfile },
  ];
  const setupLeft = setup.filter((x) => !x.done).length;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={t("cabinet.overview")} subtitle={vendor.name} />
      {/* the vendor's assistant answers clients from what it knows: keep it asking until it knows enough */}
      {(assistant.percent < 100 || assistant.pending > 0) && (
        <Link href={routes.vendorAssistant} className="surface-ink flex items-center gap-4 rounded-[28px] p-5 text-white transition-transform active:scale-[0.99]">
          <VoiceOrb size="sm" listening={false} />
          <span className="min-w-0 flex-1">
            <span className="block font-heading text-lg">{t("vcab.aiKnows", { p: assistant.percent })}</span>
            <span className="mt-0.5 block text-sm text-white/70">
              {assistant.pending > 0 ? tn("vcab.aiPending", assistant.pending) : t("vcab.aiKnowsHint")}
            </span>
            <span className="mt-3 block h-1 overflow-hidden rounded-full bg-white/15">
              <span className="block h-full rounded-full bg-sun" style={{ width: `${assistant.percent}%` }} />
            </span>
          </span>
          <span className="shrink-0 rounded-full bg-sun px-4 py-2 text-sm font-medium text-sun-foreground max-sm:hidden">{t("vcab.aiContinue")}</span>
        </Link>
      )}
      {setupLeft > 0 && live.length === 0 && (
        <Section title={t("vcab.setupTitle", { done: setup.length - setupLeft, total: setup.length })}>
          <div className="mb-4 h-1 overflow-hidden rounded-full bg-muted">
            <div className="h-full rounded-full bg-primary" style={{ width: `${((setup.length - setupLeft) / setup.length) * 100}%` }} />
          </div>
          <ul className="grid gap-1 sm:grid-cols-2">
            {setup.map((x) => (
              <li key={x.text}>
                <Link href={x.href} className="flex items-center gap-3 rounded-lg px-2 py-2 text-sm hover:bg-muted">
                  <span
                    className={
                      x.done
                        ? "flex size-5 items-center justify-center rounded-full bg-success text-white"
                        : "size-5 rounded-full border border-border"
                    }
                  >
                    {x.done && <Check className="size-3" strokeWidth={3} />}
                  </span>
                  <span className={x.done ? "text-muted-foreground line-through decoration-foreground/20" : ""}>{x.text}</span>
                </Link>
              </li>
            ))}
          </ul>
        </Section>
      )}
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <Kpi label={t("vcab.available")} value={money(bal.available)} note={t("vcab.availableNote")} />
        <Kpi label={t("cabinet.frozen")} value={money(bal.held)} note={t("vcab.frozenNote")} tone="primary" />
        <Kpi label={t("vp.bookingsCount")} value={num(live.length)} note={t("vcab.conversion", { p: conversion.toFixed(1) })} />
        <Kpi
          label={t("vp.views")}
          value={num(views)}
          note={t("vcab.socialNote", { f: num(ordersDone), l: num(likes) })}
          tone="gold"
        />
      </div>

      {/* availability is the vendor's daily tool: it lives on the overview, not a separate page */}
      <div id="calendar" className="scroll-mt-24">
        <VendorCalendar key={vendor.id} vendor={vendor} />
      </div>

      <Section title={t("vcab.revenueChart")}>
        <LineChart data={weekly} format={money} height={180} />
      </Section>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
        <Section
          title={t("cabinet.upcoming")}
          action={
            <Link href={routes.vendorBookings} className="text-sm text-primary hover:underline">
              {t("cabinet.all")}
            </Link>
          }
        >
          <VendorBookingList rows={liveRows.filter((r) => r.booking.date >= todayIso).slice(0, 5)} />
        </Section>
        <Section title={t("vcab.weekdayChart")}>
          <BarChart data={weekdays} height={140} />
        </Section>
      </div>
    </div>
  );
}
