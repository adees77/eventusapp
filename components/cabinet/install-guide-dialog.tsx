"use client";

import { RefreshCw, Smartphone } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { NotificationSetup } from "@/components/landing/notification-setup";
import { InstallControls, InstallScreen } from "@/components/landing/install-demo";
import { useInstallDetected } from "@/components/landing/install-prompt";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { useT } from "@/lib/i18n";
import { routes } from "@/lib/routes";
import { reloadApp, useUpdateAvailable } from "@/components/layout/update-watcher";

export function InstallGuideDialog({ dark = false, compact = false }: { dark?: boolean; compact?: boolean }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const available = useUpdateAvailable();
  const installed = useInstallDetected();
  const buttonClass = cn(
    "h-9 shrink-0 gap-1.5 px-2.5 sm:px-3",
    dark && "border-white/20 bg-white/10 text-white hover:bg-white/20 hover:text-white",
  );

  if (available) {
    return (
      <Button
        variant="outline"
        aria-label={t("install.update")}
        title={t("install.update")}
        className={cn(buttonClass, compact && "max-sm:w-9 max-sm:px-0", !dark && "border-primary/30 text-primary")}
        onClick={reloadApp}
      >
        <RefreshCw aria-hidden className="size-4" />
        <span className={cn(compact && "hidden sm:inline")}>{t("install.update")}</span>
      </Button>
    );
  }
  if (installed) return <NotificationSetup placement="header" compact={compact} />;

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger
        aria-label={t("install.title")}
        render={
          <Button
            variant="outline"
            className={cn(
              buttonClass,
              compact && "max-sm:w-9 max-sm:px-0",
            )}
          />
        }
      >
        <Smartphone aria-hidden className="size-4" />
        <span className={cn(compact && "hidden sm:inline")}>{t("install.shortTitle")}</span>
      </DialogTrigger>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-[28px] sm:max-w-xl">
        <DialogHeader className="pr-8">
          <DialogTitle className="display text-2xl">{t("install.title")}</DialogTitle>
          <DialogDescription>{t("install.account")}</DialogDescription>
        </DialogHeader>
        <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] sm:items-center">
          <div className="flex">{open && <InstallScreen embedded />}</div>
          <div className="flex flex-col gap-3">
            <InstallControls />
            <Link href={routes.install} className="w-fit text-sm font-medium text-primary hover:underline">
              {t("install.showSteps")}
            </Link>
          </div>
        </div>
        {open && <NotificationSetup />}
      </DialogContent>
    </Dialog>
  );
}
