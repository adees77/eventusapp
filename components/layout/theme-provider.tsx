"use client";

import { ThemeProvider as NextThemeProvider, useTheme } from "next-themes";
import { useSyncExternalStore, type ReactNode } from "react";
import { brand, darkColors } from "@/config/brand";

const subscribe = () => () => {};

function BrowserThemeColor() {
  const { resolvedTheme } = useTheme();
  const mounted = useSyncExternalStore(subscribe, () => true, () => false);
  const background = mounted && resolvedTheme === "dark" ? darkColors.background : brand.colors.background;
  return <meta name="theme-color" content={background} />;
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  return (
    <NextThemeProvider attribute="class" storageKey="eventus-theme" defaultTheme="system" enableSystem disableTransitionOnChange>
      <BrowserThemeColor />
      {children}
    </NextThemeProvider>
  );
}
