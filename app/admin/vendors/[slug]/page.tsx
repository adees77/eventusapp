"use client";

import { useParams } from "next/navigation";
import { Suspense } from "react";
import { VendorProfile } from "@/components/vendor-profile/vendor-profile";

/** The vendor's public profile inside the panel: the panel has its own host and data, the main site would show a guest view */
export default function AdminVendorPage() {
  const { slug } = useParams<{ slug: string }>();
  return (
    <Suspense>
      <VendorProfile slug={slug} panel />
    </Suspense>
  );
}
