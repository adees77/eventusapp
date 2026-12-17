"use client";

import { AccountSection } from "@/components/cabinet/account-section";
import { PageHeader } from "@/components/panel";
import { VendorDocuments } from "@/components/vendor-panel/documents";
import { VendorProfileForm } from "@/components/vendor-panel/profile-form";
import { useMyVendor } from "@/components/vendor-panel/use-my-vendor";
import { useI18n } from "@/lib/i18n";
import { useEffect } from "react";

export default function Page() {
  const { t } = useI18n();
  const vendor = useMyVendor();
  // a notification about verification opens this page at the documents (#documents)
  useEffect(() => {
    const id = location.hash.slice(1);
    if (!id) return;
    const timer = setTimeout(() => document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" }), 150);
    return () => clearTimeout(timer);
  }, []);
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={t("vcab.settings")} />
      <div id="documents" className="scroll-mt-24">
        <VendorDocuments vendor={vendor} />
      </div>
      <VendorProfileForm key={vendor.id} vendor={vendor} />
      <AccountSection />
    </div>
  );
}
