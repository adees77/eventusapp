import { redirect } from "next/navigation";
import { routes } from "@/lib/routes";

/** The old vendor sign-up form: vendors now sign up in the assistant chat, like clients */
export default function VendorSetupRedirect() {
  redirect(routes.onboardingVendor);
}
