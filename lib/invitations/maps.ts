/** Map links for the invitation's place: 2GIS (most used in Bishkek) and Yandex Maps */
export type MapApp = "2gis" | "yandex";

export function mapSearch(app: MapApp, query: string): string {
  const q = encodeURIComponent(query);
  return app === "2gis" ? `https://2gis.kg/search/${q}` : `https://yandex.ru/maps/?text=${q}`;
}

/** A pasted link the guests may follow: only real 2GIS / Yandex Maps / Google Maps addresses */
export function safeMapUrl(raw?: string): { href: string; app: MapApp | "google" } | undefined {
  if (!raw) return undefined;
  try {
    const u = new URL(raw.trim());
    if (u.protocol !== "https:") return undefined;
    const h = u.hostname.replace(/^www\./, "");
    if (/(^|\.)2gis\.(kg|ru|kz|com)$/.test(h) || h === "go.2gis.com") return { href: u.href, app: "2gis" };
    if (/(^|\.)yandex\.(ru|kg|kz|com)$/.test(h) && u.pathname.startsWith("/maps")) return { href: u.href, app: "yandex" };
    if (h === "maps.app.goo.gl" || ((h === "google.com" || h.endsWith(".google.com")) && u.pathname.startsWith("/maps"))) return { href: u.href, app: "google" };
    return undefined;
  } catch {
    return undefined;
  }
}
