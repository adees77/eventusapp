import { NextResponse, type NextRequest } from "next/server";
import { brand } from "@/config/brand";

/**
 * Admin lives on its own subdomain in production: admin.eventusai.app.
 * - admin host: "/" → "/admin"; anything outside the admin area goes back to the main site.
 * - main host (eventusai.app, www): "/admin…" moves to the admin host.
 * Other hosts (localhost, Vercel previews) are left alone.
 */
const ADMIN_HOST = `admin.${brand.domain}`;
const MAIN_HOSTS = new Set([brand.domain, `www.${brand.domain}`]);
const MAIN_ORIGIN = `https://www.${brand.domain}`;

/** Paths the admin host serves as is: the admin area itself and what sign-in needs. */
const ADMIN_HOST_PATHS = ["/admin", "/api", "/auth", "/welcome"];

const under = (path: string, prefix: string) => path === prefix || path.startsWith(`${prefix}/`);

export function proxy(request: NextRequest) {
  const host = (request.headers.get("host") ?? "").split(":")[0].toLowerCase();
  const { pathname, search } = request.nextUrl;

  if (host === ADMIN_HOST) {
    if (pathname === "/") return NextResponse.redirect(new URL(`/admin${search}`, request.url));
    if (ADMIN_HOST_PATHS.some((p) => under(pathname, p))) return NextResponse.next();
    return NextResponse.redirect(new URL(`${pathname}${search}`, MAIN_ORIGIN));
  }

  if (MAIN_HOSTS.has(host) && under(pathname, "/admin")) {
    return NextResponse.redirect(new URL(`${pathname}${search}`, `https://${ADMIN_HOST}`));
  }

  return NextResponse.next();
}

export const config = {
  // Skip Next internals and files with an extension (icons, manifest, images).
  matcher: ["/((?!_next/|.*\\.[a-zA-Z0-9]+$).*)"],
};
