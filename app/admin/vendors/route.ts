import { routes } from "@/lib/routes";

export function GET() {
  return new Response(null, { status: 307, headers: { location: routes.adminUsersForRole("vendor") } });
}
