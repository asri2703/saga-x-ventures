/**
 * Brands: Asri's clients and his own brands, each reading HQ's content
 * through the API with its own key. Pure types and rules.
 */

export const LANGS = ["en", "ms"] as const;
export type Lang = (typeof LANGS)[number];
export const LANG_NAMES: Record<Lang, string> = { en: "English", ms: "Bahasa Melayu" };

export function isLang(v: string): v is Lang {
  return (LANGS as readonly string[]).includes(v);
}

export const FEATURES = ["articles", "insights", "education", "cot", "macro", "feeds"] as const;
export type Feature = (typeof FEATURES)[number];
export const FEATURE_NAMES: Record<Feature, string> = {
  articles: "Articles",
  insights: "Insights and market prediction",
  education: "Education guides",
  cot: "Smart money (COT)",
  macro: "Economic data",
  feeds: "News feed (our briefs)",
};

export function isFeature(v: string): v is Feature {
  return (FEATURES as readonly string[]).includes(v);
}

export type Brand = {
  id: string;
  name: string;
  slug: string;
  contact_email: string | null;
  website: string | null;
  languages: string[];
  features: string[];
  active: boolean;
  /** Last day of access, YYYY-MM-DD, Malaysia's calendar. Null: no end date. */
  expires_on: string | null;
  rate_per_minute: number;
  notes: string | null;
  created_at: string;
  updated_at: string;
};

export type BrandKey = {
  id: string;
  brand_id: string;
  label: string | null;
  prefix: string;
  created_at: string;
  last_used_at: string | null;
  revoked_at: string | null;
};

export type Access = "ok" | "inactive" | "expired" | "feature" | "language";

/** Today's date in Malaysia, YYYY-MM-DD. */
export function malaysiaDay(now: Date): string {
  return new Date(now.getTime() + 8 * 3_600_000).toISOString().slice(0, 10);
}

/** Whether a brand may read this feature in this language today. */
export function brandAccess(
  brand: Pick<Brand, "active" | "expires_on" | "features" | "languages">,
  feature: Feature | null,
  lang: Lang,
  now: Date,
): Access {
  if (!brand.active) return "inactive";
  if (brand.expires_on && brand.expires_on < malaysiaDay(now)) return "expired";
  if (!brand.languages.includes(lang)) return "language";
  if (feature && !brand.features.includes(feature)) return "feature";
  return "ok";
}

export const ACCESS_MESSAGE: Record<Exclude<Access, "ok">, { status: number; error: string }> = {
  inactive: { status: 403, error: "This brand's access is switched off." },
  expired: { status: 403, error: "This brand's access has ended. Contact us to renew." },
  feature: { status: 403, error: "This brand's plan does not include this feed." },
  language: { status: 403, error: "This brand's plan does not include this language." },
};

/** A URL-safe slug from a brand name. */
export function brandSlug(name: string): string {
  return (
    name
      .normalize("NFKD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 40) || "brand"
  );
}
