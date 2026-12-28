"use client";

import { Bell, BellOff, MoreHorizontal, Plus, Search } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { VendorBlockDialog } from "@/components/admin/vendor-block-dialog";
import { VendorEditDialog } from "@/components/admin/vendor-edit-dialog";
import { Empty, PageHeader, Segmented, inputClass } from "@/components/panel";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { NativeSelect } from "@/components/ui/native-select";
import { Monogram, VerifiedSeal } from "@/components/vendor/badges";
import { setUserBlocked, updateVendor } from "@/lib/data/actions";
import { CITIES } from "@/lib/data/seed/catalog";
import type { Vendor } from "@/lib/data/types";
import { useAction } from "@/lib/data/use-action";
import { useAdminUsers, useSuggestedDirections, type AdminAccountFilter, type AdminPushFilter, type AdminUserSort } from "@/lib/data/views/admin";
import { useCategories } from "@/lib/data/views/catalog";
import { useIsDemo } from "@/lib/demo/mode";
import { useI18n } from "@/lib/i18n";
import { routes } from "@/lib/routes";
import { cn } from "@/lib/utils";

export default function AdminUsersPage() {
  return (
    <Suspense>
      <AdminUsers />
    </Suspense>
  );
}

function AdminUsers() {
  const { run } = useAction();
  const { t, date, l, num } = useI18n();
  const categories = useCategories();
  const demo = useIsDemo();
  const requestedRole = useSearchParams().get("role");
  const role = requestedRole === "client" || requestedRole === "vendor" ? requestedRole : "all";
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<AdminUserSort>("recent");
  const [push, setPush] = useState<AdminPushFilter>("all");
  const [filter, setFilter] = useState<AdminAccountFilter>("available");
  const [editing, setEditing] = useState<Vendor | "new" | null>(null);
  const [blocking, setBlocking] = useState<Vendor | null>(null);
  const isVendorTab = role === "vendor";
  const { rows, total, counts } = useAdminUsers(q, role, sort, push, isVendorTab ? filter : "all");

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={t("acab.users")}
        subtitle={t("acab.usersCount", { n: isVendorTab ? rows.length : total })}
        action={demo && isVendorTab && (
          <Button className="h-10 px-4" onClick={() => setEditing("new")}>
            <Plus />
            {t("admin.add")}
          </Button>
        )}
      />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Segmented<"all" | "client" | "vendor">
          value={role}
          onChange={(next) => window.history.replaceState(null, "", routes.adminUsersForRole(next))}
          options={[
            { value: "all", label: t("common.all") },
            { value: "client", label: t("roles.client") },
            { value: "vendor", label: t("roles.vendor") },
          ]}
        />
        <Segmented
          value={sort}
          onChange={setSort}
          options={[
            { value: "recent", label: t("acab.sortRecent") },
            { value: "created", label: t("acab.sortCreated") },
          ]}
        />
      </div>
      {isVendorTab && (
        <>
          <Segmented
            value={filter}
            onChange={setFilter}
            options={[
              { value: "available", label: `${t("acab.availableAccounts")} · ${counts.available}` },
              { value: "unverified", label: `${t("acab.unverified")} · ${counts.unverified}` },
              { value: "hidden", label: `${t("admin.hidden")} · ${counts.hidden}` },
              { value: "blocked", label: `${t("acab.blockedAccounts")} · ${counts.blocked}` },
            ]}
          />
          <SuggestedDirections />
        </>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <label className="relative block w-full max-w-sm">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" strokeWidth={1.5} />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("admin.search")} className={cn(inputClass, "pl-9")} />
        </label>
        <NativeSelect aria-label={t("acab.pushFilter")} value={push} onChange={(e) => setPush(e.target.value as AdminPushFilter)}>
          <option value="all">{t("acab.pushFilter")}</option>
          <option value="enabled">{t("acab.pushEnabled")}</option>
          <option value="disabled">{t("acab.pushDisabled")}</option>
        </NativeSelect>
      </div>

      {rows.length ? (
        <ul className="divide-y divide-border rounded-2xl bg-card">
          {rows.map(({ user, vendor: profile, accountRole, bookings, lastActiveAt, activeOffers }) => {
            const vendor = isVendorTab ? profile : undefined;
            const name = vendor?.name || user.name || user.email || user.id;
            const showProfile = vendor && !user.blocked;
            const category = showProfile && l(categories.find((c) => c.id === vendor.category)?.name);
            const city = showProfile && l(CITIES[vendor.city]);
            return (
              <li key={user.id} className={cn("flex flex-wrap items-center gap-3 px-4 py-3", user.blocked && "bg-muted/40")}>
                <Monogram name={name} className="size-9 rounded-full text-sm" />
                <div className="min-w-0 flex-1">
                  <div className="flex min-w-0 items-center gap-1.5 text-sm font-medium">
                    {showProfile ? (
                      <Link href={routes.adminVendor(vendor.slug)} className="truncate hover:underline">{name}</Link>
                    ) : (
                      <span className={cn("truncate", user.blocked && "text-muted-foreground line-through")}>{name}</span>
                    )}
                    {showProfile && vendor.verified && <VerifiedSeal />}
                  </div>
                  <div className="truncate text-xs text-muted-foreground">
                    {t(`roles.${accountRole}`)}
                    {user.email && ` · ${user.email}`}
                    {user.createdAt && ` · ${date(user.createdAt.slice(0, 10), "d MMM yyyy")}`}
                    {accountRole === "client" && ` · ${t("acab.bookingsCount", { n: bookings })}`}
                    {lastActiveAt
                      ? ` · ${t("acab.lastActive", { time: date(lastActiveAt, lastActiveAt.length > 10 ? "d MMM, HH:mm" : "d MMM yyyy") })}`
                      : ` · ${t("acab.lastActiveNever")}`}
                  </div>
                  {showProfile && (
                    <div className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-text-secondary">
                      {category && <span>{category}</span>}
                      {city && <span>{city}</span>}
                      <span>{t("admin.rating")} {vendor.rating ? num(vendor.rating) : "—"}</span>
                      <span>{t("admin.offers")} {num(activeOffers)}</span>
                      <span className="inline-flex items-center gap-1.5">
                        <span className={cn("size-1.5 rounded-full", vendor.hidden ? "bg-muted-foreground" : "bg-success")} />
                        {t(vendor.hidden ? "admin.hidden" : "admin.visible")}
                      </span>
                      {!!vendor.customDirections?.length && <span className="text-primary">{vendor.customDirections.join(" · ")}</span>}
                    </div>
                  )}
                  {vendor && user.blocked && (
                    <div className="mt-1 text-xs text-destructive">{t("acab.accountBlocked")}</div>
                  )}
                  {accountRole !== "admin" && user.pushSubscribed !== undefined && (
                    <div className={cn("mt-1 flex w-fit items-center gap-1.5 text-xs", user.pushSubscribed ? "text-primary" : "text-muted-foreground")}>
                      {user.pushSubscribed ? <Bell className="size-3.5" /> : <BellOff className="size-3.5" />}
                      {t(user.pushSubscribed ? "acab.pushEnabled" : "acab.pushDisabled")}
                    </div>
                  )}
                </div>
                {accountRole !== "admin" && (
                  vendor ? (
                    <DropdownMenu>
                      <DropdownMenuTrigger render={<Button variant="ghost" size="icon-lg" aria-label={t("common.more")} />}>
                        <MoreHorizontal />
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end" className="w-56">
                        {!user.blocked && (
                          <>
                            <DropdownMenuItem render={<Link href={routes.adminVendor(vendor.slug)} />}>{t("acab.openProfile")}</DropdownMenuItem>
                            <DropdownMenuItem onClick={() => setEditing(vendor)}>{t("admin.edit")}</DropdownMenuItem>
                            <DropdownMenuItem onClick={() => run(() => updateVendor(vendor.id, { hidden: !vendor.hidden }))}>
                              {t(vendor.hidden ? "admin.show" : "admin.hide")}
                            </DropdownMenuItem>
                            <DropdownMenuItem onClick={() => run(() => updateVendor(vendor.id, { verified: !vendor.verified }))}>
                              {t(vendor.verified ? "admin.unverify" : "admin.verify")}
                            </DropdownMenuItem>
                          </>
                        )}
                        <DropdownMenuItem className={cn(!user.blocked && "text-destructive")} onClick={() => setBlocking(vendor)}>
                          {t(user.blocked ? "acab.unblockAccount" : "acab.blockAccount")}
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  ) : (
                    <Button
                      variant="outline"
                      className="h-8 px-3 text-xs"
                      onClick={() => run(() => setUserBlocked(user.id, !user.blocked), {
                        notice: t(user.blocked ? "acab.unblocked" : "acab.blocked"),
                      })}
                    >
                      {t(user.blocked ? "acab.unblock" : "acab.block")}
                    </Button>
                  )
                )}
              </li>
            );
          })}
        </ul>
      ) : (
        <Empty>{t("acab.usersEmpty")}</Empty>
      )}

      <VendorBlockDialog vendor={blocking} onClose={() => setBlocking(null)} />
      <VendorEditDialog editing={editing} onClose={() => setEditing(null)} />
    </div>
  );
}

/** Directions vendors named in their own words: candidates for new categories. */
function SuggestedDirections() {
  const { t } = useI18n();
  const list = useSuggestedDirections();
  if (!list.length) return null;
  return (
    <div className="rounded-2xl bg-cream p-4">
      <div className="text-sm font-medium">{t("acab.suggestedDirections")}</div>
      <p className="mt-0.5 text-xs text-text-secondary">{t("acab.suggestedDirectionsHint")}</p>
      <div className="mt-3 flex flex-wrap gap-1.5">
        {list.map(({ name, count }) => (
          <span key={name} className="inline-flex h-8 items-center gap-1.5 rounded-full bg-card px-3 text-sm">
            {name}
            <span className="text-xs text-muted-foreground tabular-nums">{count}</span>
          </span>
        ))}
      </div>
    </div>
  );
}
