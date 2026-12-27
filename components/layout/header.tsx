"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { InstallGuideDialog } from "@/components/cabinet/install-guide-dialog";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { Logo } from "@/components/brand/logo";
import { useI18n } from "@/lib/i18n";
import { useUnreadCount } from "@/lib/data/views/messaging";
import { useOwnVendor } from "@/lib/data/views/vendor";
import { useActor, useSession } from "@/lib/session";
import { cn } from "@/lib/utils";
import { DemoBadge } from "./demo-badge";
import { NotificationsBell } from "./notifications-bell";
import { CreateMenu } from "./create-menu";
import { HOME_BY_ROLE, NAV_BY_ROLE, isActive } from "./nav-items";
import { routes } from "@/lib/routes";
import { brand } from "@/config/brand";

export function Header() {
  const { t } = useI18n();
  const role = useSession((s) => s.role);
  const pathname = usePathname();
  const items = NAV_BY_ROLE[role];
  const actor = useActor();
  const unread = useUnreadCount(actor);
  const ownVendor = useOwnVendor();
  const mySlug = role === "vendor" ? ownVendor?.slug : undefined;
  const onMine = !!mySlug && pathname === routes.vendor(mySlug);
  const on = (href: string) => (href === routes.me ? onMine : isActive(pathname, href) && !(href === routes.feed && onMine));

  return (
    <header className="sticky top-0 z-40 bg-background/85 backdrop-blur-md print:hidden">
      <div className="container-app flex h-14 items-center gap-4 md:h-16">
        <Link href={HOME_BY_ROLE[role]} className="shrink-0" aria-label={brand.name}>
          <Logo className="max-sm:gap-2 max-sm:[&>svg]:h-3.5 max-[420px]:[&>span]:hidden" />
        </Link>

        <nav className="ml-4 hidden items-center gap-1 lg:flex xl:ml-8">
          {items.filter((item) => !item.create).map((item) => (
            <Link
              key={item.href}
              href={item.href}
              aria-current={on(item.href) ? "page" : undefined}
              className={cn(
                "tab-highlight flex h-9 items-center whitespace-nowrap rounded-full px-4 text-sm text-text-secondary transition-colors hover:bg-foreground/[0.05] hover:text-foreground",
                on(item.href) && "bg-foreground/[0.07] text-foreground",
              )}
            >
              {t(item.label)}
              {item.href === routes.inbox && unread > 0 && (
                <span className="ml-2 text-xs text-current tabular-nums">
                  {unread}
                </span>
              )}
            </Link>
          ))}
        </nav>

        <div className="ml-auto flex items-center gap-1.5 sm:gap-3 xl:gap-4">
          {items.some((i) => i.create) && <CreateMenu variant="header" />}
          {role !== "admin" && <InstallGuideDialog />}
          <ThemeToggle />
          <DemoBadge />
          <NotificationsBell />
        </div>
      </div>
    </header>
  );
}
