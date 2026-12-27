"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { InstallGuideDialog } from "@/components/cabinet/install-guide-dialog";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { Logo } from "@/components/brand/logo";
import { LinkButton } from "@/components/ui/link-button";
import { brand } from "@/config/brand";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { routes } from "@/lib/routes";

import { GUEST_NAV, isActive } from "./nav-items";

export function GuestBar() {
  const { t } = useI18n();
  const pathname = usePathname();
  return (
    <header className="sticky top-0 z-30 bg-background/85 backdrop-blur-md">
      <div className="container-app flex h-14 items-center gap-3 md:h-16">
        <Link href={routes.home} aria-label={brand.name} className="shrink-0">
          <Logo className="max-sm:gap-2 max-sm:[&>svg]:h-3.5 max-[420px]:[&>span]:hidden" />
        </Link>
        <nav className="ml-2 hidden items-center gap-1 text-sm lg:flex xl:ml-6">
          {GUEST_NAV.map(({ href, label }) => (
            <Link
              key={href}
              href={href}
              aria-current={isActive(pathname, href) ? "page" : undefined}
              className={cn("tab-highlight whitespace-nowrap rounded-full px-2.5 py-2 xl:px-4 transition-colors", isActive(pathname, href) ? "bg-foreground/[0.07] text-foreground" : "text-text-secondary hover:text-foreground")}
            >
              {t(label)}
            </Link>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-1.5">
          <ThemeToggle />
          <InstallGuideDialog compact />
          <Link href={routes.welcome} className="hidden h-9 items-center whitespace-nowrap px-3 text-sm text-text-secondary transition-colors hover:text-foreground sm:flex">
            {t("landing.signIn")}
          </Link>
          <LinkButton href={routes.welcome} variant="sun" aria-label={t("demo.signUp")} className="h-9 whitespace-nowrap px-2.5 text-xs sm:px-4 sm:text-sm">
            {t("demo.signUp")}
          </LinkButton>
        </div>
      </div>
    </header>
  );
}
