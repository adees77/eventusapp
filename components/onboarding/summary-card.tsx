"use client";

import { LogoMark } from "@/components/brand/logo";
import { CITIES } from "@/lib/data/seed/catalog";
import { useCategories } from "@/lib/data/views/catalog";
import { useI18n } from "@/lib/i18n";
import type { Answers, StepId } from "@/lib/onboarding/script";
import { eventTitle } from "./labels";

/** The onboarding result set like a printed card (same paper + gold hairline as the home InvitationCard). */
export function SummaryCard({
  answers,
  onEdit,
  onConfirm,
  busy,
}: {
  answers: Answers;
  onEdit: (step: StepId) => void;
  onConfirm: () => void;
  busy: boolean;
}) {
  const { t, l, date, money, tn } = useI18n();
  const categories = useCategories();
  const cat = (id?: string) => l(categories.find((c) => c.id === id)?.name);
  const none = <span className="text-muted-foreground">{t("onboarding.summary.none")}</span>;

  const rows: { step: StepId; label: string; value: React.ReactNode }[] =
    answers.role === "vendor"
      ? [
          { step: "bizName", label: t("onboarding.summary.bizName"), value: answers.bizName },
          { step: "category", label: t("onboarding.summary.category"), value: cat(answers.category) },
          { step: "city", label: t("onboarding.summary.city"), value: l(CITIES[answers.city ?? ""]) },
          { step: "phone", label: t("onboarding.summary.phone"), value: answers.phone || none },
          { step: "tagline", label: t("onboarding.summary.tagline"), value: answers.tagline },
          {
            step: "offerTitle",
            label: t("onboarding.summary.offer"),
            value: answers.offerTitle ? `${answers.offerTitle}${answers.offerPrice ? ` · ${money(answers.offerPrice)}` : ""}` : none,
          },
          { step: "photos", label: t("onboarding.summary.photos"), value: answers.photoCount ? String(answers.photoCount) : none },
        ]
      : [
          { step: "date", label: t("onboarding.summary.date"), value: answers.date ? date(answers.date, "d MMMM yyyy, EEEE") : none },
          { step: "city", label: t("onboarding.summary.city"), value: l(CITIES[answers.city ?? ""]) },
          { step: "guests", label: t("onboarding.summary.guests"), value: tn("common.guests", answers.guests ?? 0) },
          {
            step: "budget",
            label: t("onboarding.summary.budget"),
            value: answers.budget ? money(answers.budget) : t("onboarding.summary.budgetUnknown"),
          },
          {
            step: "priorities",
            label: t("onboarding.summary.priorities"),
            value: answers.priorities?.length ? answers.priorities.map(cat).join(", ") : none,
          },
        ];

  const heading = answers.role === "vendor" ? answers.bizName : eventTitle(answers, t);

  return (
    <div className="w-full max-w-md animate-rise rounded-2xl bg-[var(--paper)] p-2.5 shadow-lift sm:p-3">
      <div className="rounded-md border border-gold/50 px-4 pt-6 pb-4 sm:px-7 sm:pt-7 sm:pb-5">
        <div className="flex flex-col items-center text-center">
          <LogoMark className="h-2.5 w-auto text-gold" title="" />
          <p className="mt-4 font-serif text-xl leading-tight [text-wrap:balance] sm:text-2xl">{heading}</p>
          <span className="mt-4 h-px w-10 bg-gold/60" aria-hidden />
        </div>
        <dl className="mt-5 divide-y divide-border/70">
          {rows.map((r) => (
            <div
              key={r.step}
              className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-3 gap-y-1 py-2.5 sm:grid-cols-[7rem_minmax(0,1fr)_auto] sm:gap-y-0"
            >
              <dt className="text-xs text-muted-foreground">{r.label}</dt>
              <dd className="col-span-2 text-sm leading-snug break-words sm:col-span-1 sm:col-start-2 sm:row-start-1">{r.value}</dd>
              <button
                type="button"
                onClick={() => onEdit(r.step)}
                disabled={busy}
                className="col-start-2 row-start-1 shrink-0 text-xs text-primary transition-colors hover:text-primary-hover disabled:opacity-50 sm:col-start-3"
              >
                {t("onboarding.edit")}
              </button>
            </div>
          ))}
        </dl>
        <button
          type="button"
          onClick={onConfirm}
          disabled={busy}
          className="mt-5 h-11 w-full rounded-xl bg-primary text-md text-primary-foreground transition-colors hover:bg-primary-hover disabled:opacity-60"
        >
          {busy ? t("onboarding.creating") : t("onboarding.confirm")}
        </button>
      </div>
    </div>
  );
}
