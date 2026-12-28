import { routes } from "@/lib/routes";

export async function GET(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const target = new URL(routes.adminVendor(slug), request.url);
  const tab = new URL(request.url).searchParams.get("tab");
  if (tab) target.searchParams.set("tab", tab);
  return Response.redirect(target, 307);
}
