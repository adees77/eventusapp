"use client";

import { Smartphone } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { InstallControls, InstallScreen } from "@/components/landing/install-demo";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { useT } from "@/lib/i18n";
import { routes } from "@/lib/routes";

export function InstallGuideDialog({ dark = false }: { dark?: boolean }) {
  const t = useT();
  const [open, setOpen] = useState(false);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button variant="outline" size="sm" className={dark ? "shrink-0 border-white/25 bg-white/10 text-white hover:bg-white/20 hover:text-white" : "shrink-0"} />}>
        <Smartphone className="size-4" />
        {t("install.title")}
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
      </DialogContent>
    </Dialog>
  );
}
