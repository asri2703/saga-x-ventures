import type { Category } from "@/lib/terminal/classify";

/**
 * Articles for Mastery Signal's members: news write-ups in Malay, one per
 * wire story Asri picks, with an AI illustration. Pure types and helpers.
 */

export const ARTICLE_CATEGORIES = {
  emas: "Harga Emas",
  matawang: "Matawang",
  ekonomi: "Data Ekonomi",
  "bank-pusat": "Bank Pusat",
  geopolitik: "Geopolitik",
  dagangan: "Perdagangan dan Tarif",
  tenaga: "Minyak dan Tenaga",
} as const;
export type ArticleCategory = keyof typeof ARTICLE_CATEGORIES;

/** Each wire section lands in the members' category it reads most like. */
const FROM_WIRE: Record<Category, ArticleCategory> = {
  geopolitics: "geopolitik",
  politics: "geopolitik",
  fed: "bank-pusat",
  "central-banks": "bank-pusat",
  "us-data": "ekonomi",
  "global-data": "ekonomi",
  trade: "dagangan",
  energy: "tenaga",
  dollar: "matawang",
  "gold-demand": "emas",
  "market-stress": "emas",
};

export function categoryFor(wire: Category | null | undefined): ArticleCategory {
  return wire ? FROM_WIRE[wire] : "emas";
}

export function isArticleCategory(value: string): value is ArticleCategory {
  return value in ARTICLE_CATEGORIES;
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
  status: "draft" | "published";
  created_at: string;
  updated_at: string;
  published_at: string | null;
};

/**
 * A URL slug from a Malay title: lower case, plain letters and digits,
 * words joined by hyphens, at most 70 characters, plus a short suffix so two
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
  return [base || "artikel", tail].filter(Boolean).join("-");
}
