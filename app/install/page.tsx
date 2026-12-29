"use client";

import { NotificationSetup } from "@/components/landing/notification-setup";
import { InstallBrand, InstallControls, InstallScreen } from "@/components/landing/install-demo";
import { useInstallDetected } from "@/components/landing/install-prompt";
import { LinkButton } from "@/components/ui/link-button";
import { useT } from "@/lib/i18n";
import { routes } from "@/lib/routes";

export default function InstallPage() {
  const t = useT();
  const installed = useInstallDetected();
  return (
    <main className="container-app flex min-h-dvh items-center justify-center py-10">
      <section className="w-full max-w-md space-y-5 rounded-[28px] bg-card p-6 shadow-soft">
        <InstallBrand />
        {!installed && <h1 className="display text-3xl">{t("install.title")}</h1>}
        {!installed && <InstallScreen embedded />}
        <InstallControls detailed />
        <NotificationSetup />
        {!installed && <p className="text-sm text-text-secondary">{t("install.account")}</p>}
        {!installed && <LinkButton href={routes.appStart} variant="outline">{t("install.open")}</LinkButton>}
      </section>
    </main>
  );
}
