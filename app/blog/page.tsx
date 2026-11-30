"use client";

import { useState } from "react";
import { ArticleCard } from "@/components/blog/article-card";
import { BlogShell } from "@/components/blog/blog-shell";
import { ARTICLES, BLOG_CATEGORIES, type BlogCategory } from "@/lib/blog";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";

/** Public blog: the newest article big, then a grid filtered by rubric */
export default function BlogPage() {
  const { t } = useI18n();
  const [cat, setCat] = useState<BlogCategory | null>(null);
  const list = cat ? ARTICLES.filter((a) => a.category === cat) : ARTICLES;
  const [first, ...rest] = list;
  const cats = BLOG_CATEGORIES.filter((c) => ARTICLES.some((a) => a.category === c));

  return (
    <BlogShell
      hero={
        <div className="container-app mt-8 md:mt-14">
          <div className="text-sm text-sun">{t("blog.kicker")}</div>
          <h1 className="display mt-3 max-w-3xl text-[34px] break-words hyphens-auto md:text-6xl">{t("blog.heading")}</h1>
          <p className="mt-5 max-w-2xl text-md leading-relaxed text-white/75">{t("blog.intro")}</p>
        </div>
      }
    >
      <main className="container-app flex flex-col gap-8 py-8 md:gap-10 md:py-12">
        <div className="-mx-4 flex gap-1.5 overflow-x-auto px-4 pb-1 [scrollbar-width:none] md:mx-0 md:flex-wrap md:px-0">
          {[null, ...cats].map((c) => (
            <button
              key={c ?? "all"}
              type="button"
              onClick={() => setCat(c)}
              aria-pressed={cat === c}
              className={cn(
                "h-9 shrink-0 rounded-full px-4 text-sm font-medium transition-colors",
                cat === c ? "bg-ink text-white" : "bg-foreground/[0.045] text-text-secondary hover:text-foreground",
              )}
            >
              {c ? t(`blog.cat.${c}`) : t("blog.all")}
            </button>
          ))}
        </div>
        {first && <ArticleCard article={first} big />}
        {rest.length > 0 && (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 md:gap-5">
            {rest.map((a) => (
              <ArticleCard key={a.slug} article={a} />
            ))}
          </div>
        )}
      </main>
    </BlogShell>
  );
}
