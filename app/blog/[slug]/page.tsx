"use client";

import { ArrowLeft, Lightbulb } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArticleCard, ArticleMeta } from "@/components/blog/article-card";
import { BlogShell } from "@/components/blog/blog-shell";
import { LinkButton } from "@/components/ui/link-button";
import { findArticle, relatedArticles } from "@/lib/blog";
import { unsplash } from "@/lib/data/seed/photos";
import { useI18n } from "@/lib/i18n";
import { routes } from "@/lib/routes";

/** One blog article: title in the dark header, cover, sections with a sticky contents list, CTA and related articles */
export default function ArticlePage() {
  const { slug } = useParams<{ slug: string }>();
  const { t, cl: locale } = useI18n();
  const article = findArticle(slug);

  const back = (
    <Link href={routes.blog} className="inline-flex items-center gap-1.5 text-sm text-white/60 transition-colors hover:text-white">
      <ArrowLeft className="size-4" />
      {t("blog.back")}
    </Link>
  );

  if (!article) {
    return (
      <BlogShell
        hero={
          <div className="container-app mt-8 md:mt-14">
            {back}
            <h1 className="display mt-6 text-[34px] md:text-6xl">{t("blog.notFound")}</h1>
          </div>
        }
      >
        <div className="py-10" />
      </BlogShell>
    );
  }

  const sid = (i: number) => `s${i + 1}`;

  return (
    <BlogShell
      hero={
        <div className="container-app mt-8 md:mt-14">
          {back}
          <ArticleMeta article={article} className="mt-6 text-white/55 [&>span:first-child]:bg-white/10 [&>span:first-child]:text-white" />
          <h1 className="display mt-4 max-w-4xl text-[32px] break-words hyphens-auto md:text-6xl">{article.title[locale]}</h1>
          <p className="mt-5 max-w-2xl text-md leading-relaxed text-white/75">{article.excerpt[locale]}</p>
        </div>
      }
    >
      <main className="container-app py-8 md:py-12">
        <div className="relative aspect-[16/9] overflow-hidden rounded-[28px] bg-cream md:aspect-[21/9]">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={unsplash(article.cover, 1600, 760)} alt="" className="absolute inset-0 size-full object-cover" />
        </div>

        <div className="mt-10 grid grid-cols-1 gap-10 md:mt-14 lg:grid-cols-[240px_minmax(0,1fr)] lg:gap-16">
          <nav aria-label={t("blog.contents")} className="hidden lg:block">
            <div className="sticky top-6">
              <div className="text-xs font-medium text-muted-foreground">{t("blog.contents")}</div>
              <ol className="mt-3 flex flex-col gap-1 text-sm">
                {article.sections.map((s, i) => (
                  <li key={i}>
                    <a href={`#${sid(i)}`} className="block rounded-xl px-3 py-1.5 text-text-secondary transition-colors hover:bg-foreground/[0.045] hover:text-foreground">
                      {s.title[locale]}
                    </a>
                  </li>
                ))}
              </ol>
            </div>
          </nav>

          <article className="flex max-w-[720px] flex-col gap-10">
            {article.sections.map((s, i) => (
              <section key={i} id={sid(i)} className="scroll-mt-6">
                <h2 className="display text-2xl break-words hyphens-auto md:text-[28px]">{s.title[locale]}</h2>
                <div className="mt-4 flex flex-col gap-4 text-[15px] leading-relaxed text-text-secondary md:text-base">
                  {s.blocks.map((b, j) =>
                    "list" in b ? (
                      <ul key={j} className="flex flex-col gap-2.5">
                        {b.list.map((item, k) => (
                          <li key={k} className="flex gap-3">
                            <span className="mt-[9px] size-1.5 shrink-0 rounded-full bg-sun" aria-hidden />
                            <span>{item[locale]}</span>
                          </li>
                        ))}
                      </ul>
                    ) : "tip" in b ? (
                      <div key={j} className="flex gap-3 rounded-3xl bg-cream p-5 text-foreground">
                        <Lightbulb className="mt-0.5 size-5 shrink-0 text-primary" />
                        <p>{b.tip[locale]}</p>
                      </div>
                    ) : (
                      <p key={j}>{b.p[locale]}</p>
                    ),
                  )}
                </div>
              </section>
            ))}

            <div className="surface-ink flex flex-col gap-4 rounded-[28px] p-6 md:p-8">
              <h2 className="display text-2xl md:text-3xl">{t("blog.ctaTitle")}</h2>
              <p className="max-w-lg text-sm leading-relaxed text-white/70">{t("blog.ctaText")}</p>
              <LinkButton href={routes.welcome} variant="sun" className="h-11 w-fit px-6">
                {t("blog.ctaBtn")}
              </LinkButton>
            </div>
          </article>
        </div>

        <section className="mt-14 md:mt-20">
          <h2 className="display text-2xl md:text-4xl">{t("blog.related")}</h2>
          <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 md:gap-5">
            {relatedArticles(article).map((a) => (
              <ArticleCard key={a.slug} article={a} />
            ))}
          </div>
        </section>
      </main>
    </BlogShell>
  );
}
