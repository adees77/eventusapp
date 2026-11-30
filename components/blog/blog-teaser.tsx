"use client";

/** «From the blog» block on the client landing, between the story and the footer: the three newest articles */
import { ArrowUpRight } from "lucide-react";
import { ArticleCard } from "@/components/blog/article-card";
import { LinkButton } from "@/components/ui/link-button";
import { ARTICLES } from "@/lib/blog";
import { useI18n } from "@/lib/i18n";
import { routes } from "@/lib/routes";

export function BlogTeaser() {
  const { t } = useI18n();
  return (
    <section id="blog" className="container-app py-14 md:py-20">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="display text-3xl md:text-5xl">{t("blog.fromBlog")}</h2>
          <p className="mt-2 text-text-secondary">{t("blog.fromBlogText")}</p>
        </div>
        <LinkButton href={routes.blog} variant="outline" className="h-10 px-5">
          {t("blog.allArticles")}
          <ArrowUpRight className="size-4" />
        </LinkButton>
      </div>
      <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 md:gap-5">
        {ARTICLES.slice(0, 3).map((a) => (
          <ArticleCard key={a.slug} article={a} />
        ))}
      </div>
    </section>
  );
}
