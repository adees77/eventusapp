import { NextResponse, type NextRequest } from "next/server";
import { brand } from "@/config/brand";
import { adminCookieName, verifyAdminSession } from "@/lib/admin/session";

/**
 * The admin panel lives only on admin.eventusai.app, behind its own password (lib/admin/session.ts).
 * - admin host: "/" → the sign-in page /admin/login; /admin/* needs a valid panel session, else sign-in;
 *   anything outside the panel goes to the main site.
 * - main host (eventusai.app, www): /admin* moves to the admin host.
 * - every host (localhost, previews too): /admin pages are never served without a panel session.
 */
const ADMIN_HOST = `admin.${brand.domain}`;
const MAIN_HOSTS = new Set([brand.domain, `www.${brand.domain}`]);
const MAIN_ORIGIN = `https://www.${brand.domain}`;
const LOGIN = "/admin/login";

const under = (path: string, prefix: string) => path === prefix || path.startsWith(`${prefix}/`);

/** The panel is not for search engines, frames or caches */
function harden(res: NextResponse): NextResponse {
  res.headers.set("x-robots-tag", "noindex, nofollow");
  res.headers.set("x-frame-options", "DENY");
  res.headers.set("referrer-policy", "no-referrer");
  res.headers.set("cache-control", "no-store");
  return res;
}

async function hasPanelSession(request: NextRequest) {
  const secure = request.nextUrl.protocol === "https:";
  return verifyAdminSession(request.cookies.get(adminCookieName(secure))?.value);
}

export async function proxy(request: NextRequest) {
  const host = (request.headers.get("host") ?? "").split(":")[0].toLowerCase();
  const { pathname, search } = request.nextUrl;
  const onAdminHost = host === ADMIN_HOST;

  if (MAIN_HOSTS.has(host) && (under(pathname, "/admin") || under(pathname, "/api/admin"))) {
    return NextResponse.redirect(new URL(under(pathname, "/admin") ? LOGIN : pathname, `https://${ADMIN_HOST}`));
  }

  if (onAdminHost) {
    if (pathname === "/") return harden(NextResponse.redirect(new URL(LOGIN, request.url)));
    if (!under(pathname, "/admin") && !under(pathname, "/api/admin")) {
      return NextResponse.redirect(new URL(`${pathname}${search}`, MAIN_ORIGIN));
    }
  }

  if (under(pathname, "/admin") && pathname !== LOGIN) {
    if (!(await hasPanelSession(request))) return harden(NextResponse.redirect(new URL(LOGIN, request.url)));
    return harden(NextResponse.next());
  }

  if (pathname === LOGIN || onAdminHost) return harden(NextResponse.next());
  return NextResponse.next();
}

export const config = {
  // Skip Next internals and files with an extension (icons, manifest, images).
  matcher: ["/((?!_next/|.*\\.[a-zA-Z0-9]+$).*)"],
};
