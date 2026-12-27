import type { Metadata, Viewport } from "next";
import { Cormorant_Garamond, Golos_Text, Marck_Script } from "next/font/google";
import { cookies } from "next/headers";
import { AnalyticsProvider } from "@/components/analytics/analytics-provider";
import { ConsentBanner } from "@/components/analytics/consent-banner";
import { appIcon } from "@/lib/pwa";
import { ThemeProvider } from "@/components/layout/theme-provider";
import { AppShell } from "@/components/layout/app-shell";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { brand, brandCssVariables } from "@/config/brand";
import type { Locale } from "@/lib/data/types";
import { I18nProvider } from "@/lib/i18n";
import { DEFAULT_LOCALE, LOCALE_COOKIE, LOCALES } from "@/lib/i18n/locales";
import "./globals.css";

const golos = Golos_Text({ variable: "--font-golos", subsets: ["latin", "cyrillic"], weight: ["400", "500", "600"] });
const cormorant = Cormorant_Garamond({
  variable: "--font-cormorant",
  subsets: ["latin", "cyrillic"],
  weight: ["400", "500", "600"],
});

/** Handwritten display face, used only inside invitation pages */
const script = Marck_Script({ variable: "--font-script", subsets: ["latin", "cyrillic"], weight: "400" });

export const metadata: Metadata = {
  title: { default: brand.name, template: `%s · ${brand.name}` },
  description: brand.tagline.ru,
  applicationName: brand.name,
  icons: {
    icon: [{ url: appIcon("icon-192.png"), sizes: "192x192", type: "image/png" }, { url: brand.logo.mark, type: "image/svg+xml" }],
    apple: { url: appIcon("apple-touch-icon.png"), sizes: "180x180", type: "image/png" },
  },
  // home-screen launch on iPhone: full screen, no Safari bars
  appleWebApp: { capable: true, title: brand.shortName, statusBarStyle: "default" },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const cookieLocale = (await cookies()).get(LOCALE_COOKIE)?.value as Locale | undefined;
  const locale = cookieLocale && LOCALES.includes(cookieLocale) ? cookieLocale : DEFAULT_LOCALE;

  return (
    <html lang={locale} suppressHydrationWarning className={`${golos.variable} ${cormorant.variable} ${script.variable} h-full antialiased`}>
      <head>
        <style dangerouslySetInnerHTML={{ __html: brandCssVariables() }} />
      </head>
      <body className="min-h-full">
        <I18nProvider initialLocale={locale}>
          <ThemeProvider>
            <TooltipProvider>
              <AppShell>
                <AnalyticsProvider />
                {children}
              </AppShell>
              <ConsentBanner />
              <Toaster position="top-center" />
            </TooltipProvider>
          </ThemeProvider>
        </I18nProvider>
      </body>
    </html>
  );
}
