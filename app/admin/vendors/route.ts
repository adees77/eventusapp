import { routes } from "@/lib/routes";

export function GET(request: Request) {
  return Response.redirect(new URL(routes.adminUsersForRole("vendor"), request.url), 307);
}
