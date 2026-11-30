"use client";

/**
 * The landing top bar, shared by both stories, the blog and the legal pages: logo, the centred
 * «for clients | I'm a vendor | blog» switch (on phones — its own row under the logo), language, sign-in and the main CTA.
 */
import { BriefcaseBusiness, ChevronDown, FileText, Newspaper, ScrollText, ShieldCheck, UsersRound } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Logo } from "@/components/brand/logo";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { LinkButton } from "@/components/ui/link-button";
import { useAuth } from "@/lib/auth/store";
import { LOCALES, useI18n } from "@/lib/i18n";
import { routes } from "@/lib/routes";
import { cn } from "@/lib/utils";
import { brand } from "@/config/brand";

export function SiteTopBar({
  dark,
  startHref = routes.welcome,
  onStart,
  className = "absolute inset-x-0 top-0",
}: {
  dark: boolean;
  startHref?: string;
  onStart?: () => void;
  /** position: over the story stage by default; static inside the dark header of the blog and legal pages */
  className?: string;
}) {
  const { t, locale, setLocale } = useI18n();
  const pathname = usePathname();
  const router = useRouter();
  // «/» sends a signed-in visitor to their home, so with an account the landing lives at /landing
  const signedIn = !!useAuth((s) => s.userId);
  const home = signedIn ? routes.landing : routes.home;
  const tabs = [
    { href: home, label: t("landing.navClients"), icon: UsersRound },
    { href: routes.forVendors, label: t("landing.navVendors"), icon: BriefcaseBusiness },
    { href: routes.blog, label: t("landing.navBlog"), icon: Newspaper },
  ] as const;
  const docsActive = pathname === routes.privacy || pathname === routes.terms;
  const on = dark ? "bg-white/15" : "bg-foreground/[0.07]";
  return (
    <header className={cn("container-app z-20 flex h-16 items-center gap-2 md:h-20 md:gap-3", className)}>
      <Link href={home} aria-label={brand.name} className={cn("shrink-0 whitespace-nowrap", dark && "[&_*]:!text-white")}>
        <Logo />
      </Link>
      {/* «for clients | I'm a vendor» — the switch between the two stories, centred so vendors find their way at once */}
      <nav
        aria-label={t("landing.navLabel")}
        className={cn(
          "flex items-center gap-0.5 rounded-full p-1 text-xs backdrop-blur-md sm:text-sm",
          // phones: its own centred row under the logo; md: in the bar; lg: dead centre of the bar
          "max-md:absolute max-md:top-full max-md:left-1/2 max-md:-translate-x-1/2 md:mx-auto lg:absolute lg:top-1/2 lg:left-1/2 lg:-translate-x-1/2 lg:-translate-y-1/2",
          dark ? "bg-ink/75" : "bg-white/75",
        )}
      >
        {tabs.map(({ href, label, icon: Icon }) => {
          const active = pathname === href || (href === home && pathname === routes.home) || (href === routes.blog && pathname.startsWith(`${routes.blog}/`));
          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex h-8 items-center gap-1.5 rounded-full px-2.5 font-medium whitespace-nowrap transition-colors sm:h-9 sm:px-4",
                active ? (dark ? "bg-white/15 text-white" : "bg-ink text-white") : "opacity-75 hover:opacity-100",
              )}
            >
              <Icon className={cn("size-3.5 max-sm:hidden", active && "text-sun")} />
              {label}
            </Link>
          );
        })}
        {/* legal documents: one compact item with a menu, so the switch still fits a phone */}
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <button
                type="button"
                className={cn(
                  "flex h-8 items-center gap-1 rounded-full px-2.5 font-medium whitespace-nowrap transition-colors outline-none sm:h-9 sm:px-4",
                  docsActive ? (dark ? "bg-white/15 text-white" : "bg-ink text-white") : "opacity-75 hover:opacity-100",
                )}
              />
            }
          >
            <FileText className={cn("size-3.5 max-sm:hidden", docsActive && "text-sun")} />
            {t("landing.navDocs")}
            <ChevronDown className="size-3.5 opacity-60 max-sm:hidden" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56 rounded-2xl p-1.5">
            <DropdownMenuItem onClick={() => router.push(routes.privacy)} className="h-10 rounded-xl px-3">
              <ShieldCheck className="size-4" />
              {t("landing.footPrivacy")}
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => router.push(routes.terms)} className="h-10 rounded-xl px-3">
              <ScrollText className="size-4" />
              {t("landing.footTerms")}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </nav>
      <div className="ml-auto flex shrink-0 items-center gap-1.5 md:ml-0 lg:ml-auto">
        <div className="hidden gap-0.5 lg:flex">
          {LOCALES.map((x) => (
            <button
              key={x}
              type="button"
              onClick={() => setLocale(x)}
              aria-pressed={x === locale}
              className={cn("h-8 rounded-full px-2.5 text-xs uppercase transition-colors", x === locale ? on : "opacity-60 hover:opacity-100")}
            >
              {x}
            </button>
          ))}
        </div>
        {!signedIn && (
          <Link href={routes.welcome} className="hidden h-9 items-center px-3 text-sm opacity-75 transition-opacity hover:opacity-100 md:flex">
            {t("landing.signIn")}
          </Link>
        )}
        {/* with an account /welcome forwards to the app's home */}
        <LinkButton href={signedIn ? routes.welcome : startHref} variant="sun" className="h-9 px-3.5 sm:px-4" onClick={onStart}>
          {t(signedIn ? "landing.openApp" : "landing.start")}
        </LinkButton>
      </div>
    </header>
  );
}
