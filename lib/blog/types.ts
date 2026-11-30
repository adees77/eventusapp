import type { LText } from "@/lib/data/types";

/** Blog rubrics; labels live in messages `blog.cat.*` */
export const BLOG_CATEGORIES = ["planning", "budget", "traditions", "vendors", "guests", "ideas"] as const;
export type BlogCategory = (typeof BLOG_CATEGORIES)[number];

/** A paragraph, a bullet list, or a highlighted tip */
export type BlogBlock = { p: LText } | { list: LText[] } | { tip: LText };

export type BlogArticle = {
  slug: string;
  category: BlogCategory;
  /** Unsplash photo id (see lib/data/seed/photos.ts) */
  cover: string;
  /** ISO date of publication */
  date: string;
  minutes: number;
  title: LText;
  excerpt: LText;
  sections: { title: LText; blocks: BlogBlock[] }[];
};
