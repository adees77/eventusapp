"use client";

import { ArrowRight, BriefcaseBusiness, CalendarHeart } from "lucide-react";
import { useRouter } from "next/navigation";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { Logo } from "@/components/brand/logo";
import { LanguagePicker } from "@/components/auth/language-picker";
import { completeClientSignup } from "@/lib/data/actions";
import { useAction } from "@/lib/data/use-action";
import { useT } from "@/lib/i18n";
import { routes } from "@/lib/routes";

export default function OnboardingPage() {
  const t = useT();
  const router = useRouter();
  const { run, pending } = useAction();

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-3xl flex-col px-5 py-6 sm:px-8 sm:py-10">
      <header className="flex items-center justify-between gap-3">
        <Logo />
        <ThemeToggle />
      </header>
      <div className="flex flex-1 flex-col justify-center gap-8 py-10 sm:py-16">
        <LanguagePicker />
        <div>
          <h1 className="font-heading text-4xl leading-tight tracking-tight sm:text-5xl">{t("signup.title")}</h1>
          <p className="mt-3 text-text-secondary">{t("signup.subtitle")}</p>
        </div>
        <div className="grid gap-3 sm:grid-cols-2" aria-busy={pending}>
          <button
            type="button"
            disabled={pending}
            onClick={() => void run(completeClientSignup, { onSuccess: () => router.replace(routes.assistant) })}
            className="group flex items-center gap-3 rounded-3xl border border-border bg-card p-4 text-start transition-colors hover:border-ink/30 hover:bg-cream disabled:opacity-60 sm:flex-wrap sm:p-5"
          >
            <CalendarHeart aria-hidden="true" className="size-11 shrink-0 rounded-2xl bg-sun p-2.5 text-sun-foreground" />
            <span className="flex-1 sm:min-w-[75%]">
              <span className="block text-lg font-semibold">{t("signup.client")}</span>
              <span className="mt-0.5 block text-sm text-text-secondary">{t("signup.clientHint")}</span>
            </span>
            <ArrowRight aria-hidden="true" className="size-5 shrink-0 text-text-secondary transition-transform group-hover:translate-x-0.5 sm:hidden" />
          </button>
          <button
            type="button"
            disabled={pending}
            onClick={() => router.push(routes.onboardingVendor)}
            className="group flex items-center gap-3 rounded-3xl border border-border bg-card p-4 text-start transition-colors hover:border-ink/30 hover:bg-cream disabled:opacity-60 sm:flex-wrap sm:p-5"
          >
            <BriefcaseBusiness aria-hidden="true" className="size-11 shrink-0 rounded-2xl bg-ink p-2.5 text-white" />
            <span className="flex-1 sm:min-w-[75%]">
              <span className="block text-lg font-semibold">{t("signup.vendor")}</span>
              <span className="mt-0.5 block text-sm text-text-secondary">{t("signup.vendorHint")}</span>
            </span>
            <ArrowRight aria-hidden="true" className="size-5 shrink-0 text-text-secondary transition-transform group-hover:translate-x-0.5 sm:hidden" />
          </button>
        </div>
      </div>
    </main>
  );
}
