"use client";

import { Bell, BellOff, Search } from "lucide-react";
import { useState } from "react";
import { Empty, PageHeader, Segmented, inputClass } from "@/components/panel";
import { Button } from "@/components/ui/button";
import { NativeSelect } from "@/components/ui/native-select";
import { Monogram } from "@/components/vendor/badges";
import { setUserBlocked } from "@/lib/data/actions";
import { useAdminUsers, type AdminPushFilter, type AdminUserSort } from "@/lib/data/views/admin";
import type { Role } from "@/lib/data/types";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { useAction } from "@/lib/data/use-action";

export default function AdminUsers() {
  const { run } = useAction();
  const { t, date } = useI18n();
  const [q, setQ] = useState("");
  const [role, setR] = useState<Role | "all">("all");
  const [sort, setSort] = useState<AdminUserSort>("recent");
  const [push, setPush] = useState<AdminPushFilter>("all");
  const { rows, total } = useAdminUsers(q, role, sort, push);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={t("acab.users")} subtitle={t("acab.usersCount", { n: total })} />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Segmented
          value={role}
          onChange={setR}
          options={[
            { value: "all", label: t("common.all") },
            { value: "client", label: t("roles.client") },
            { value: "vendor", label: t("roles.vendor") },
            { value: "admin", label: t("roles.admin") },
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
      {!rows.length && <Empty>{t("acab.usersEmpty")}</Empty>}
      <ul className="divide-y divide-border rounded-2xl bg-card">
        {rows.map(({ user: u, bookings, lastActiveAt }) => (
          <li key={u.id} className={cn("flex flex-wrap items-center gap-3 px-4 py-3", u.blocked && "bg-muted/40")}>
            <Monogram name={u.name || "?"} className="size-9 rounded-full text-sm" />
            <div className="min-w-0 flex-1">
              <div className={cn("truncate text-sm font-medium", u.blocked && "text-muted-foreground line-through")}>
                {u.name || u.email || u.id}
              </div>
              <div className="truncate text-xs text-muted-foreground">
                {t(`roles.${u.role}`)}
                {u.email && ` · ${u.email}`}
                {u.createdAt && ` · ${date(u.createdAt.slice(0, 10), "d MMM yyyy")}`}
                {u.role === "client" && ` · ${t("acab.bookingsCount", { n: bookings })}`}
                {lastActiveAt
                  ? ` · ${t("acab.lastActive", { time: date(lastActiveAt, lastActiveAt.length > 10 ? "d MMM, HH:mm" : "d MMM yyyy") })}`
                  : ` · ${t("acab.lastActiveNever")}`}
              </div>
              {u.role !== "admin" && u.pushSubscribed !== undefined && (
                <div className={cn("mt-1 flex w-fit items-center gap-1.5 text-xs", u.pushSubscribed ? "text-primary" : "text-muted-foreground")}>
                  {u.pushSubscribed ? <Bell className="size-3.5" /> : <BellOff className="size-3.5" />}
                  {t(u.pushSubscribed ? "acab.pushEnabled" : "acab.pushDisabled")}
                </div>
              )}
            </div>
            {u.role !== "admin" && (
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  className="h-8 px-3 text-xs"
                  onClick={() => run(() => setUserBlocked(u.id, !u.blocked), { notice: u.blocked ? t("acab.unblocked") : t("acab.blocked") })}
                >
                  {u.blocked ? t("acab.unblock") : t("acab.block")}
                </Button>
              </div>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
