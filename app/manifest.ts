import type { MetadataRoute } from "next";
import { appIcon } from "@/lib/pwa";
import { routes } from "@/lib/routes";
import { brand } from "@/config/brand";

/** Web app manifest: lets the site be added to the home screen and open full screen, like a native app */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: brand.name,
    short_name: brand.shortName,
    description: brand.tagline.ru,
    lang: "ru",
    start_url: routes.appStart,
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: brand.colors.background,
    theme_color: brand.colors.background,
    categories: ["lifestyle", "shopping"],
    icons: [
      { src: appIcon("icon-192.png"), sizes: "192x192", type: "image/png", purpose: "any" },
      { src: appIcon("icon-512.png"), sizes: "512x512", type: "image/png", purpose: "any" },
      { src: appIcon("maskable-512.png"), sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
