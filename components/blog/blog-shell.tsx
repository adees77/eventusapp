"use client";

/**
 * Frame of the public blog (/blog, /blog/[slug]) and the legal pages: a dark rounded header with the
 * landing's top bar («for clients | I'm a vendor | blog»), the page's hero inside it, then the content and the landing footer.
 */
import type { ReactNode } from "react";
import { Footer } from "@/components/landing/footer";
import { SiteTopBar } from "@/components/landing/site-top-bar";
import { cn } from "@/lib/utils";

export function BlogShell({ hero, children, heroClassName }: { hero: ReactNode; children: ReactNode; heroClassName?: string }) {
  return (
    <div className="min-h-dvh bg-background">
      <div className="p-2 md:p-3">
        <header className={cn("surface-ink overflow-hidden rounded-[28px] pb-10 md:rounded-[36px] md:pb-14", heroClassName)}>
          {/* on phones the switch drops to its own row under the logo — leave room for it */}
          <SiteTopBar dark className="relative max-md:mb-12" />
          {hero}
        </header>
      </div>
      {children}
      <Footer />
    </div>
  );
}
