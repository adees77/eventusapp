"use client";

/** Blog article card: photo, rubric, title, excerpt, date and read time. `big` — the featured one on top of /blog */
import { ArrowUpRight } from "lucide-react";
import Link from "next/link";
import type { BlogArticle } from "@/lib/blog";
import { unsplash } from "@/lib/data/seed/photos";
import { useI18n } from "@/lib/i18n";
import { routes } from "@/lib/routes";
import { cn } from "@/lib/utils";

export function articleDate(iso: string, locale: "ru" | "en") {
  return new Date(iso).toLocaleDateString(locale === "ru" ? "ru-RU" : "en-GB", { day: "numeric", month: "long", year: "numeric" });
}

export function ArticleMeta({ article, className }: { article: BlogArticle; className?: string }) {
  const { t, cl: locale } = useI18n();
  return (
    <div className={cn("flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground", className)}>
      <span className="rounded-full bg-cream px-2.5 py-1 font-medium text-foreground">{t(`blog.cat.${article.category}`)}</span>
      <span>{articleDate(article.date, locale)}</span>
      <span aria-hidden>·</span>
      <span>{t("blog.minutes", { n: article.minutes })}</span>
    </div>
  );
}

export function ArticleCard({ article, big }: { article: BlogArticle; big?: boolean }) {
  const { t, cl: locale } = useI18n();
  return (
    <Link
      href={routes.article(article.slug)}
      className={cn(
        "group flex flex-col overflow-hidden rounded-[28px] bg-card transition-shadow hover:shadow-[0_20px_50px_-30px_rgb(0_0_0/0.35)]",
        big && "md:grid md:grid-cols-[1.25fr_1fr]",
      )}
    >
      <div className={cn("relative overflow-hidden bg-cream", big ? "aspect-[16/10] md:aspect-auto md:min-h-[380px]" : "aspect-[16/10]")}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={unsplash(article.cover, big ? 1200 : 720, big ? 760 : 450)}
          alt=""
          loading="lazy"
          className="absolute inset-0 size-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
        />
      </div>
      <div className={cn("flex flex-1 flex-col gap-3 p-5", big && "md:justify-center md:gap-4 md:p-10")}>
        <ArticleMeta article={article} />
        <h3 className={cn("display break-words hyphens-auto", big ? "text-2xl md:text-4xl" : "text-xl")}>{article.title[locale]}</h3>
        <p className={cn("text-sm leading-relaxed text-text-secondary", !big && "line-clamp-3")}>{article.excerpt[locale]}</p>
        <span className="mt-auto flex items-center gap-1 pt-1 text-sm font-medium text-primary">
          {t("blog.read")}
          <ArrowUpRight className="size-4 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
        </span>
      </div>
    </Link>
  );
}
