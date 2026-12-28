import { routes } from "@/lib/routes";

export async function GET(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const path = routes.adminVendor(slug);
  const tab = new URL(request.url).searchParams.get("tab");
  const location = tab ? `${path}?${new URLSearchParams({ tab })}` : path;
  return new Response(null, { status: 307, headers: { location } });
}
