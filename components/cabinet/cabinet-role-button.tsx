"use client";

import { BriefcaseBusiness, UserRound } from "lucide-react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { LinkButton } from "@/components/ui/link-button";
import { switchCabinetRole } from "@/lib/data/actions";
import { useAction } from "@/lib/data/use-action";
import { useOwnVendor } from "@/lib/data/views/vendor";
import { useT } from "@/lib/i18n";
import { routes } from "@/lib/routes";

export function CabinetRoleButton({ role, dark = false }: { role: "client" | "vendor"; dark?: boolean }) {
  const t = useT();
  const router = useRouter();
  const vendor = useOwnVendor();
  const { run, pending } = useAction();
  const className = dark ? "h-10 border-white/20 bg-white/10 text-white hover:bg-white/20 hover:text-white" : "h-10";
  if (role === "client" && !vendor) {
    return (
      <LinkButton href={routes.onboardingVendor} variant="outline" className={className}>
        <BriefcaseBusiness aria-hidden className="size-4" />
        {t("cabinet.becomeVendor")}
      </LinkButton>
    );
  }

  const next = role === "client" ? "vendor" : "client";
  const Icon = next === "client" ? UserRound : BriefcaseBusiness;
  return (
    <Button
      type="button"
      variant="outline"
      className={className}
      pending={pending}
      onClick={() => void run(() => switchCabinetRole(next), {
        onSuccess: () => router.replace(next === "client" ? routes.dashboard : routes.vendorHome),
      })}
    >
      <Icon aria-hidden className="size-4" />
      {t(next === "client" ? "cabinet.openClient" : "cabinet.openVendor")}
    </Button>
  );
}
