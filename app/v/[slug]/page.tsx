import { redirect } from "next/navigation";
import { routes } from "@/lib/routes";

/** The short link a vendor puts into Instagram, Telegram…: eventusai.app/v/name → the profile */
export default async function ShortVendorLink({ params }: PageProps<"/v/[slug]">) {
  const { slug } = await params;
  redirect(routes.vendor(decodeURIComponent(slug)));
}
