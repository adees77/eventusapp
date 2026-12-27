"use client";

/**
 * The landing top bar, shared by both stories, the blog and the legal pages: logo and plain links
 * (blog, privacy, terms) on the left, language, sign-in and the main CTA on the right. The «for clients |
 * I'm a vendor» switch hangs centred just under the bar on every screen; on phones and tablets the links
 * live in the footer.
 */
import { BriefcaseBusiness, UsersRound } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { InstallGuideDialog } from "@/components/cabinet/install-guide-dialog";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { Logo } from "@/components/brand/logo";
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
  // «/» sends a signed-in visitor to their home, so with an account the landing lives at /landing
  const signedIn = !!useAuth((s) => s.userId);
  const home = signedIn ? routes.landing : routes.home;
  const audiences = [
    { href: home, label: t("landing.navClients"), icon: UsersRound, active: pathname === home || pathname === routes.home || pathname === routes.landing },
    { href: routes.forVendors, label: t("landing.navVendors"), icon: BriefcaseBusiness, active: pathname === routes.forVendors },
  ];
  const links = [
    { href: routes.blog, label: t("landing.navBlog"), active: pathname === routes.blog || pathname.startsWith(`${routes.blog}/`) },
    { href: routes.privacy, label: t("landing.footPrivacy"), active: pathname === routes.privacy },
    { href: routes.terms, label: t("landing.footTerms"), active: pathname === routes.terms },
  ];
  const on = dark ? "bg-white/15" : "bg-foreground/[0.07]";
  return (
    <header className={cn("container-app relative z-20 flex h-16 items-center gap-2 md:h-20 md:gap-3", className)}>
      <Link href={home} aria-label={brand.name} className={cn("shrink-0 whitespace-nowrap", dark && "[&_*]:!text-white")}>
        <Logo className="max-sm:gap-2 max-sm:[&>svg]:h-3.5 max-[420px]:[&>span]:hidden" />
      </Link>
      <nav aria-label={t("landing.navLinks")} className="ml-4 hidden items-center gap-1 lg:flex">
        {links.map(({ href, label, active }) => (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={cn("h-9 rounded-full px-3 text-sm leading-9 whitespace-nowrap transition-opacity", active ? cn("font-medium", on) : "opacity-70 hover:opacity-100")}
          >
            {label}
          </Link>
        ))}
      </nav>
      <div className="ml-auto flex shrink-0 items-center gap-1.5">
        {/* «for clients | I'm a vendor» — which story to read; centred under the bar */}
        <nav
          aria-label={t("landing.navLabel")}
          className={cn(
            "absolute top-full left-1/2 flex -translate-x-1/2 items-center gap-0.5 rounded-full p-1 text-sm lg:backdrop-blur-md md:-mt-1 md:text-[15px]",
            dark ? "bg-ink/75" : "bg-card/75",
          )}
        >
          {audiences.map(({ href, label, icon: Icon, active }) => (
            <Link
              key={href}
              href={href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex h-9 items-center gap-1.5 rounded-full px-3.5 font-medium whitespace-nowrap transition-colors md:h-10 md:px-5",
                active ? (dark ? "bg-white/15 text-white" : "bg-ink text-white") : "opacity-75 hover:opacity-100",
              )}
            >
              <Icon className={cn("size-4 max-sm:hidden", active && "text-sun")} />
              {label}
            </Link>
          ))}
        </nav>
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
        <ThemeToggle onInk={dark} />
        <InstallGuideDialog dark={dark} compact />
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
