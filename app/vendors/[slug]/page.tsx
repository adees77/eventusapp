"use client";

import { useParams } from "next/navigation";
import { Suspense } from "react";
import { VendorProfile } from "@/components/vendor-profile/vendor-profile";

export default function VendorPage() {
  const { slug } = useParams<{ slug: string }>();
  return (
    <Suspense>
      <VendorProfile slug={slug} />
    </Suspense>
  );
}
