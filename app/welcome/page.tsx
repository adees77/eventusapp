"use client";

import Image from "next/image";
import { Eye } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { Logo } from "@/components/brand/logo";
import { EmailSignIn } from "@/components/auth/email-sign-in";
import { GoogleButton } from "@/components/auth/google-button";
import { homeAfterSignIn } from "@/components/auth/after-sign-in";
import { HOME_BY_ROLE } from "@/components/layout/nav-items";
import { realAccounts, useAuth } from "@/lib/auth/store";
import { googleEnabled, LiveAuthError } from "@/lib/auth/supabase";
import { toast } from "sonner";
import { useAction } from "@/lib/data/use-action";
import { VendorDemoButton } from "@/components/demo/vendor-demo-button";
import { demoConfig } from "@/config/demo";
import { TEST_ACCOUNTS } from "@/lib/data/seed";
import { PHOTOS, unsplash } from "@/lib/data/seed/photos";
import { LOCALES, useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { routes } from "@/lib/routes";

export default function WelcomePage() {
  return (
    <Suspense>
      <Welcome />
    </Suspense>
  );
}

function Welcome() {
  const { t, locale, setLocale } = useI18n();
  const router = useRouter();
  // «Я исполнитель» on the landing: after sign-in the vendor goes to their own form, not the assistant
  const asVendor = useSearchParams().get("as") === "vendor";
  const signInWithGoogle = useAuth((s) => s.signInWithGoogle);
  const signInDemo = useAuth((s) => s.signInDemo);
  const pending = useAuth((s) => s.pending);
  const blocked = useAuth((s) => s.blockedNotice);
  const { run, pending: googlePending } = useAction();
  // Google is offered only once it is switched on in Supabase (Auth → Providers); until then — email only
  const [google, setGoogle] = useState(true);
  useEffect(() => {
    if (!realAccounts()) return;
    let alive = true;
    void googleEnabled().then((on) => alive && setGoogle(on));
    return () => {
      alive = false;
    };
  }, []);

  function afterSignIn() {
    router.replace(homeAfterSignIn(useAuth.getState().userId, asVendor));
  }

  return (
    <div className="grid min-h-dvh lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <div className="flex flex-col px-4 pt-6 pb-8 sm:px-8 lg:px-16 lg:pt-10">
        <div className="flex items-center justify-between">
          {/* back to the landing the visitor came from */}
          <Link href={asVendor ? routes.forVendors : routes.home} aria-label={t("landing.backToLanding")}>
            <Logo />
          </Link>
          <div className="flex gap-1">
            {LOCALES.map((l) => (
              <button
                key={l}
                type="button"
                onClick={() => setLocale(l)}
                aria-pressed={l === locale}
                className={cn(
                  "h-8 rounded-full px-3 text-xs uppercase transition-colors",
                  l === locale ? "bg-secondary font-medium text-secondary-foreground" : "text-muted-foreground hover:bg-muted",
                )}
              >
                {l}
              </button>
            ))}
          </div>
        </div>

        <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center py-12">
          {!pending && (
            <div className="animate-rise">
              <h1 className="font-heading tracking-[-0.025em] text-[34px] leading-[1.05] [text-wrap:balance] md:text-5xl">
                {t(asVendor ? "auth.vendorTitle" : "auth.title")}
              </h1>
              <p className="mt-4 text-md leading-relaxed text-text-secondary">{t(asVendor ? "auth.vendorSubtitle" : "auth.subtitle")}</p>
            </div>
          )}

          {blocked && !pending && (
            <div role="alert" className="mt-8 rounded-3xl bg-destructive/10 p-4 text-sm leading-relaxed">
              <div className="font-medium text-destructive">{t("auth.blockedTitle")}</div>
              <p className="mt-1 text-text-secondary">{t("auth.err.blocked")}</p>
            </div>
          )}

          <div className={cn("flex flex-col gap-5", !pending && (blocked ? "mt-6" : "mt-10"))}>
            {!pending && google && (
              <>
                <GoogleButton
                  onSignIn={(input) => run(() => signInWithGoogle(input), { onSuccess: afterSignIn })}
                  pending={googlePending}
                  onStart={
                    realAccounts()
                      ? () =>
                          run(() => useAuth.getState().startGoogleSignIn({ asVendor }), {
                            onError: (e) => {
                              if (!(e instanceof LiveAuthError) || e.reason !== "providerDisabled") return false;
                              toast.error(t("auth.googleUnavailable"));
                              return true;
                            },
                          })
                      : undefined
                  }
                />
                <div className="flex items-center gap-3 text-xs text-muted-foreground">
                  <span className="h-px flex-1 bg-border" />
                  {t("auth.or")}
                  <span className="h-px flex-1 bg-border" />
                </div>
              </>
            )}
            <EmailSignIn onSignedIn={afterSignIn} />
          </div>

          {!pending && (
            <>
              <p className="mt-6 text-xs leading-relaxed text-muted-foreground">
                {t("legal.agreeLead")}{" "}
                <Link href={routes.terms} className="text-primary underline-offset-4 hover:underline">
                  {t("legal.agreeTerms")}
                </Link>{" "}
                {t("legal.agreeAnd")}{" "}
                <Link href={routes.privacy} className="text-primary underline-offset-4 hover:underline">
                  {t("legal.agreePrivacy")}
                </Link>
                .
              </p>
              {/* clients look at the feed as guests; vendors open a demo cabinet to see their side */}
              {asVendor ? (
                <VendorDemoButton className="mt-10 inline-flex h-11 items-center gap-2 rounded-full bg-foreground/[0.06] px-5 text-sm font-medium transition-colors hover:bg-foreground/10 hover:no-underline" />
              ) : (
                <Link href={routes.feed} className="mt-10 inline-flex h-11 items-center gap-2 rounded-full bg-foreground/[0.06] px-5 text-sm font-medium transition-colors hover:bg-foreground/10 hover:no-underline">
                  <Eye className="size-4" />
                  {t("landing.guestFeed")}
                </Link>
              )}
              {/* seeded test accounts: open the demo as that account (demos and QA) */}
              {demoConfig.enabled && (
                <div className="mt-8 rounded-3xl bg-cream p-4">
                  <p className="text-xs text-muted-foreground">{t("auth.testAccounts")}</p>
                  <ul className="mt-2 flex flex-col gap-1">
                    {TEST_ACCOUNTS.map((a) => (
                      <li key={a.userId}>
                        <button
                          type="button"
                          onClick={() => {
                            signInDemo(a.userId);
                            router.replace(HOME_BY_ROLE.vendor);
                          }}
                          className="-mx-2 flex w-[calc(100%+16px)] items-center justify-between gap-3 rounded-lg px-2 py-2 text-left text-sm transition-colors hover:bg-muted"
                        >
                          <span>{t(`auth.test.${a.kind}`)}</span>
                          <span className="text-xs text-muted-foreground">{a.email}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </>
          )}
        </main>
      </div>

      <div className="relative hidden p-3 lg:block">
        <div className="surface-ink relative flex h-full flex-col justify-between overflow-hidden rounded-[32px] p-12">
          <Image src={unsplash(PHOTOS.halls[0], 1400, 1600)} alt="" fill priority sizes="55vw" className="object-cover opacity-25 mix-blend-luminosity" />
          <div className="absolute inset-0 bg-gradient-to-b from-ink/30 via-ink/60 to-ink" aria-hidden />
          <p className="display relative max-w-md text-4xl xl:text-5xl">
            {t("landing.titleA")} <span className="text-white/55">{t("landing.titleB")}</span>
          </p>
          <div className="relative flex max-w-md flex-col gap-3">
            <p className="ml-auto max-w-[85%] rounded-3xl rounded-br-lg bg-primary px-4 py-3 text-sm leading-relaxed">{t("landing.chatUser")}</p>
            <p className="max-w-[90%] rounded-3xl rounded-bl-lg bg-white px-4 py-3 text-sm leading-relaxed text-foreground">{t("landing.chatBot2")}</p>
          </div>
        </div>
      </div>
    </div>
  );
}
