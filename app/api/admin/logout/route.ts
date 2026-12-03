import { adminCookieName } from "@/lib/admin/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** POST /api/admin/logout — drops the admin panel session cookie */
export async function POST(req: Request) {
  const secure = new URL(req.url).protocol === "https:";
  const cookie = `${adminCookieName(secure)}=; Path=/; Max-Age=0; HttpOnly; SameSite=Strict${secure ? "; Secure" : ""}`;
  return Response.json({ ok: true }, { headers: { "set-cookie": cookie, "cache-control": "no-store" } });
}
