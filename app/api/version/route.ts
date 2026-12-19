export const dynamic = "force-dynamic";

/** GET /api/version — the id of the deployment that is live now (compared with the page's own) */
export function GET() {
  return Response.json({ id: process.env.NEXT_PUBLIC_BUILD_ID ?? "" }, { headers: { "Cache-Control": "no-store, max-age=0" } });
}
