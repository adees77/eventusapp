import { HOME_BY_ROLE, PROFILE_BY_ROLE } from "@/components/layout/nav-items";
import { readUser } from "@/lib/data/views/users";
import { isInstalledApp } from "@/lib/pwa";
import { routes } from "@/lib/routes";

/** Where a freshly signed-in account goes: the role picker or its home */
export function homeAfterSignIn(userId: string | null): string {
  const user = readUser(userId);
  if (!user || user.needsOnboarding) return routes.onboarding;
  return (isInstalledApp() ? PROFILE_BY_ROLE : HOME_BY_ROLE)[user.role];
}
