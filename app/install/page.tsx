"use client";

import { NotificationSetup } from "@/components/landing/notification-setup";
import { InstallBrand, InstallControls, InstallScreen } from "@/components/landing/install-demo";
import { LinkButton } from "@/components/ui/link-button";
import { useT } from "@/lib/i18n";
import { routes } from "@/lib/routes";

export default function InstallPage() {
  const t = useT();
  return (
    <main className="container-app flex min-h-dvh items-center justify-center py-10">
      <section className="w-full max-w-md space-y-5 rounded-[28px] bg-card p-6 shadow-soft">
        <InstallBrand />
        <h1 className="display text-3xl">{t("install.title")}</h1>
        <InstallScreen embedded />
        <InstallControls detailed />
        <NotificationSetup />
        <p className="text-sm text-text-secondary">{t("install.account")}</p>
        <LinkButton href={routes.appStart} variant="outline">{t("install.open")}</LinkButton>
      </section>
    </main>
  );
}
