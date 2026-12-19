"use client";

import { BadgeCheck, Flag, Gavel, Images, LayoutDashboard, MessageCircle, Receipt, Settings, Star, Store, Users, Wallet } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import { CabinetShell, RoleGate, type CabinetGroup } from "@/components/layout/cabinet-shell";
import { LogoMark } from "@/components/brand/logo";
import { importServerUsers, pullAdminData } from "@/lib/data/actions";
import { background } from "@/lib/data/use-action";
import type { User } from "@/lib/data/types";
import { useAdminCounters } from "@/lib/data/views/admin";
import { useSupportAdminSync, useSupportAdminUnread } from "@/lib/data/views/support";
import { useI18n } from "@/lib/i18n";
import { useActor } from "@/lib/session";
import { PANEL_ADMIN_ID } from "@/lib/auth/store";
import { routes } from "@/lib/routes";
import { brand } from "@/config/brand";

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  // the password entrance renders on its own, before anyone is an admin
  if (usePathname() === routes.adminLogin) return <>{children}</>;
  return <AdminCabinet>{children}</AdminCabinet>;
}

function AdminCabinet({ children }: { children: React.ReactNode }) {
  const { t } = useI18n();
  const actor = useActor();
  const router = useRouter();
  // only the password session acts here (proxy.ts already checked its cookie); no demo or profile admins
  const panel = actor.role === "admin" && actor.id === PANEL_ADMIN_ID;
  useEffect(() => {
    if (!panel) router.replace(routes.adminLogin);
  }, [panel, router]);
  // real sign-ups live in Supabase, not in this browser: pull them in when the panel opens
  useEffect(() => {
    if (!panel) return;
    const pull = () =>
      background(async () => {
        const res = await fetch("/api/admin/users", { cache: "no-store", credentials: "same-origin" });
        if (!res.ok) throw new Error(`admin users: ${res.status}`);
        const { users } = (await res.json()) as { users: User[] };
        await importServerUsers(users);
        // vendors, posts, reviews, bookings, money, documents, complaints, settings
        await pullAdminData();
      });
    pull();
    const onVisible = () => document.visibilityState === "visible" && pull();
    document.addEventListener("visibilitychange", onVisible);
    const timer = setInterval(() => document.visibilityState === "visible" && pull(), 30_000);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      clearInterval(timer);
    };
  }, [panel]);
  const { disputes, waiting, complaints } = useAdminCounters();
  // support chats: often while one is open, now and then elsewhere in the panel
  useSupportAdminSync(panel, usePathname().startsWith(routes.adminMessages));
  const support = useSupportAdminUnread();
  const groups: CabinetGroup[] = [
    {
      items: [
        { href: routes.admin, label: "cabinet.overview", icon: LayoutDashboard, exact: true },
        { href: routes.adminMessages, label: "acab.messages", icon: MessageCircle, badge: support },
      ],
    },
    {
      title: "acab.groupOps",
      items: [
        { href: routes.adminDisputes, label: "acab.disputes", icon: Gavel, badge: disputes },
        { href: routes.adminBookings, label: "cabinet.bookings", icon: Receipt },
        { href: routes.adminFinance, label: "vcab.finance", icon: Wallet },
      ],
    },
    {
      title: "acab.groupModeration",
      items: [
        { href: routes.adminVerification, label: "mod.verification", icon: BadgeCheck, badge: waiting },
        { href: routes.adminComplaints, label: "mod.complaints", icon: Flag, badge: complaints },
        { href: routes.adminVendors, label: "acab.vendors", icon: Store },
        { href: routes.adminUsers, label: "acab.users", icon: Users },
        { href: routes.adminPosts, label: "profile.tabPosts", icon: Images },
        { href: routes.adminReviews, label: "profile.tabReviews", icon: Star },
      ],
    },
    { items: [{ href: routes.adminSettings, label: "acab.settings", icon: Settings }] },
  ];
  return (
    <RoleGate ok={panel}>
      <CabinetShell
        groups={groups}
        head={
          <div className="flex items-center gap-3">
            <span className="flex size-10 items-center justify-center rounded-full bg-secondary">
              <LogoMark className="h-4 w-auto" />
            </span>
            <div>
              <div className="text-sm font-medium">{brand.name}</div>
              <div className="text-xs text-muted-foreground">{t("acab.console")}</div>
            </div>
          </div>
        }
      >
        {children}
      </CabinetShell>
    </RoleGate>
  );
}
