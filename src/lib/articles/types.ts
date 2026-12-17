import type { Category } from "@/lib/terminal/classify";

/**
 * Articles for every brand: news write-ups in English and Malay, one per
 * wire story Asri picks, with an AI illustration. Pure types and helpers.
 */

export const ARTICLE_CATEGORIES = {
  gold: "Gold",
  currencies: "Currencies",
  economy: "Economic Data",
  "central-banks": "Central Banks",
  geopolitics: "Geopolitics",
  trade: "Trade and Tariffs",
  energy: "Oil and Energy",
} as const;
export type ArticleCategory = keyof typeof ARTICLE_CATEGORIES;

/** Each wire section lands in the members' category it reads most like. */
const FROM_WIRE: Record<Category, ArticleCategory> = {
  geopolitics: "geopolitics",
  politics: "geopolitics",
  fed: "central-banks",
  "central-banks": "central-banks",
  "us-data": "economy",
  "global-data": "economy",
  trade: "trade",
  energy: "energy",
  dollar: "currencies",
  "gold-demand": "gold",
  "market-stress": "gold",
};

export function categoryFor(wire: Category | null | undefined): ArticleCategory {
  return wire ? FROM_WIRE[wire] : "gold";
}

export function isArticleCategory(value: string): value is ArticleCategory {
  return value in ARTICLE_CATEGORIES;
}

/** The reader's label for a stored category; an unknown one falls back to Gold. */
export function categoryLabel(value: string): string {
  return isArticleCategory(value) ? ARTICLE_CATEGORIES[value] : ARTICLE_CATEGORIES.gold;
}

export type ArticleBody = { dek: string; sections: { heading: string; text: string }[] };

export type Article = {
  id: string;
  slug: string;
  category: ArticleCategory;
  title: string;
  body: ArticleBody;
  image_url: string | null;
  image_prompt: string | null;
  image_alt: string | null;
  story_id: string | null;
  model: string | null;
  image_model: string | null;
  image_source: "ai" | "upload" | "unsplash" | "pexels" | "wikimedia" | "chart" | null;
  image_credit: string | null;
  image_link: string | null;
  title_ms: string | null;
  body_ms: ArticleBody | null;
  image_alt_ms: string | null;
  ms_status: "pending" | "ready" | "stale" | "failed" | null;
  ms_updated_at: string | null;
  /** A caption Asri wrote for social, posted verbatim by a brand. Null when he wrote none. */
  social_caption: string | null;
  status: "draft" | "published";
  created_at: string;
  updated_at: string;
  published_at: string | null;
};

/**
 * A URL slug from a title: lower case, plain letters and digits, words
 * joined by hyphens, at most 70 characters, plus a short suffix so two
 * stories with the same title never collide.
 */
export function slugFor(title: string, suffix: string): string {
  const base = title
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 70)
    .replace(/-+$/g, "");
  const tail = suffix.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 6);
  return [base || "article", tail].filter(Boolean).join("-");
}
