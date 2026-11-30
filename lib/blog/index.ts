import { ARTICLES_A } from "./articles-a";
import { ARTICLES_B } from "./articles-b";
import type { BlogArticle } from "./types";

export * from "./types";

/** All blog articles, newest first */
export const ARTICLES: BlogArticle[] = [...ARTICLES_A, ...ARTICLES_B].sort((a, b) => b.date.localeCompare(a.date));

export const findArticle = (slug: string) => ARTICLES.find((a) => a.slug === slug);

/** Same rubric first, then the newest */
export function relatedArticles(article: BlogArticle, n = 3): BlogArticle[] {
  const rest = ARTICLES.filter((a) => a.slug !== article.slug);
  return [...rest.filter((a) => a.category === article.category), ...rest.filter((a) => a.category !== article.category)].slice(0, n);
}
