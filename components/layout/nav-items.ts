import { BarChart3, CalendarHeart, CircleUserRound, LayoutGrid, Mail, MessageCircle, MessageSquareText, Shield } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { Role } from "@/lib/data/types";
import type { MessageKey } from "@/lib/i18n";
import { routes } from "@/lib/routes";

export interface NavItem {
  href: string;
  label: MessageKey;
  icon: LucideIcon;
  /** the vendor's «+» author button: opens the create menu instead of a page */
  create?: boolean;
  /** the raised EVENTUS orb in the middle of the mobile tab bar (the assistant) */
  orb?: boolean;
}

export const NAV_BY_ROLE: Record<Role, NavItem[]> = {
  // feed, invitations, the EVENTUS assistant in the middle, chats, cabinet
  client: [
    { href: routes.feed, label: "nav.feed", icon: LayoutGrid },
    { href: routes.invitations, label: "nav.invitations", icon: Mail },
    { href: routes.assistant, label: "nav.assistant", icon: MessageSquareText, orb: true },
    { href: routes.inbox, label: "nav.messages", icon: MessageCircle },
    { href: routes.dashboard, label: "nav.cabinet", icon: CalendarHeart },
  ],
  // cabinet first, then feed, the EVENTUS orb (the vendor's own assistant) in the middle, chats, own profile last (its «+» adds posts and services)
  vendor: [
    { href: routes.vendorHome, label: "nav.cabinet", icon: BarChart3 },
    { href: routes.feed, label: "nav.feed", icon: LayoutGrid },
    { href: routes.vendorAssistant, label: "nav.assistant", icon: MessageSquareText, orb: true },
    { href: routes.inbox, label: "nav.messages", icon: MessageCircle },
    { href: routes.me, label: "nav.profile", icon: CircleUserRound },
  ],
  // the panel lives on its own host: every item stays inside it (its messages are support chats, its feed is post moderation)
  admin: [
    { href: routes.admin, label: "nav.admin", icon: Shield },
    { href: routes.adminMessages, label: "nav.messages", icon: MessageCircle },
    { href: routes.adminPosts, label: "nav.feed", icon: LayoutGrid },
  ],
};

export const GUEST_NAV: NavItem[] = NAV_BY_ROLE.client.map((item) => {
  if (item.href === routes.dashboard) return { href: routes.me, label: "nav.profile", icon: CircleUserRound };
  return item;
});

export const HOME_BY_ROLE: Record<Role, string> = {
  client: routes.assistant,
  vendor: routes.vendorHome,
  admin: routes.admin,
};

export const PROFILE_BY_ROLE: Record<Role, string> = {
  client: routes.profile,
  vendor: routes.me,
  admin: routes.admin,
};

export function isActive(pathname: string, href: string) {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}
