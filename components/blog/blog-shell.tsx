"use client";

/**
 * Frame of the public blog (/blog, /blog/[slug]): a dark rounded header with the logo, links and the
 * main CTA, the page's hero inside it, then the content and the landing footer.
 */
import Link from "next/link";
import type { ReactNode } from "react";
import { Logo } from "@/components/brand/logo";
import { Footer } from "@/components/landing/footer";
import { LinkButton } from "@/components/ui/link-button";
import { useAuth } from "@/lib/auth/store";
import { useI18n } from "@/lib/i18n";
import { routes } from "@/lib/routes";
import { cn } from "@/lib/utils";
import { brand } from "@/config/brand";

export function BlogShell({ hero, children, heroClassName }: { hero: ReactNode; children: ReactNode; heroClassName?: string }) {
  const { t } = useI18n();
  const signedIn = !!useAuth((s) => s.userId);
  const home = signedIn ? routes.landing : routes.home;
  const links = [
    [home, t("landing.navClients")],
    [routes.forVendors, t("landing.navVendors")],
    [routes.blog, t("blog.title")],
  ] as const;
  return (
    <div className="min-h-dvh bg-background">
      <div className="p-2 md:p-3">
        <header className={cn("surface-ink overflow-hidden rounded-[28px] pb-10 md:rounded-[36px] md:pb-14", heroClassName)}>
          <div className="container-app flex h-16 items-center gap-3 md:h-20">
            <Link href={home} aria-label={brand.name} className="shrink-0 whitespace-nowrap [&_*]:!text-white">
              <Logo />
            </Link>
            <nav className="ml-auto hidden items-center gap-1 text-sm md:flex">
              {links.map(([href, label]) => (
                <Link key={href} href={href} className="rounded-full px-3 py-1.5 text-white/70 transition-colors hover:bg-white/10 hover:text-white">
                  {label}
                </Link>
              ))}
            </nav>
            <LinkButton href={routes.welcome} variant="sun" className="ml-auto h-9 px-4 md:ml-2">
              {t(signedIn ? "landing.openApp" : "landing.start")}
            </LinkButton>
          </div>
          {hero}
        </header>
      </div>
      {children}
      <Footer />
    </div>
  );
}
