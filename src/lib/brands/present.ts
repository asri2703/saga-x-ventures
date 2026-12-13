import { ARTICLE_CATEGORIES, type Article } from "@/lib/articles/types";
import { topicBySlug as educationTopic, type Guide } from "@/lib/education/topics";
import { topicBySlug, type Insight } from "@/lib/insights/topics";
import { isPredictionHeading } from "@/lib/insights/write";
import { pictureCaption } from "@/lib/pictures/rules";
import type { Brief } from "@/lib/terminal/brief";
import type { FeedItem } from "@/lib/terminal/store";
import type { Lang } from "./types";

/**
 * What the API hands a brand, in its language. Pure, so the shapes are
 * tested. Nothing here carries Asri's name, Mastery Signal's name or an
 * outlet's own words: brands get our writing, numbers and links.
 */

export const CATEGORY_MS: Record<keyof typeof ARTICLE_CATEGORIES, string> = {
  gold: "Emas",
  currencies: "Mata wang",
  economy: "Data ekonomi",
  "central-banks": "Bank pusat",
  geopolitics: "Geopolitik",
  trade: "Perdagangan dan tarif",
  energy: "Minyak dan tenaga",
};

export const TOPIC_MS: Record<string, string> = {
  nfp: "Laporan pekerjaan AS (NFP)",
  cpi: "Inflasi CPI",
  fomc: "Keputusan kadar Fed (FOMC)",
  pce: "Inflasi PCE",
  ppi: "Harga pengeluar (PPI)",
  gdp: "Pertumbuhan KDNK AS (GDP)",
  gold: "Pandangan mingguan emas",
};

export const PREDICTION_LABEL: Record<Lang, Record<"up" | "down" | "flat", string>> = {
  en: { up: "Gold up", down: "Gold down", flat: "Gold sideways" },
  ms: { up: "Emas naik", down: "Emas turun", flat: "Emas mendatar" },
};

export const IMAGE_CREDIT_MS: Record<string, string> = {
  "AI illustration": "Ilustrasi AI",
};

type Picture = {
  image_url: string | null;
  image_alt: string | null;
  image_alt_ms?: string | null;
  image_source: string | null;
  image_credit: string | null;
  image_link: string | null;
};

export function presentImage(p: Picture, lang: Lang) {
  if (!p.image_url) return null;
  const credit = pictureCaption(p.image_source ?? "ai", p.image_credit);
  return {
    url: p.image_url,
    alt: (lang === "ms" ? p.image_alt_ms : null) ?? p.image_alt ?? "",
    credit: credit && lang === "ms" ? (IMAGE_CREDIT_MS[credit] ?? credit.replace(/^Photo:/, "Foto:")) : credit,
    credit_link: p.image_link,
  };
}

/** True when the piece has a Malay version that is ready to show. */
export function hasMalay(item: { title_ms: string | null; body_ms: unknown; ms_status: string | null }): boolean {
  return Boolean(item.title_ms && item.body_ms && (item.ms_status === "ready" || item.ms_status === "stale"));
}

export function presentArticle(a: Article, lang: Lang) {
  const ms = lang === "ms" && hasMalay(a);
  const body = ms && a.body_ms ? a.body_ms : a.body;
  return {
    id: a.id,
    slug: a.slug,
    language: ms ? "ms" : "en",
    category: a.category,
    category_label: lang === "ms" ? (CATEGORY_MS[a.category] ?? a.category) : (ARTICLE_CATEGORIES[a.category] ?? a.category),
    title: ms && a.title_ms ? a.title_ms : a.title,
    summary: body.dek,
    social_caption: a.social_caption,
    sections: body.sections,
    image: presentImage(a, lang),
    published_at: a.published_at,
    updated_at: a.updated_at,
  };
}

export function presentInsight(i: Insight, lang: Lang) {
  // Older insights may have been written in Malay to begin with.
  const nativeMs = i.language === "ms";
  const ms = lang === "ms" && (nativeMs || hasMalay(i));
  const useMsCopy = ms && !nativeMs && i.body_ms;
  const body = useMsCopy && i.body_ms ? i.body_ms : i.body;
  const title = useMsCopy && i.title_ms ? i.title_ms : i.title;
  const prediction = body.sections.find((s) => isPredictionHeading(s.heading));
  return {
    id: i.id,
    language: ms ? "ms" : nativeMs ? "ms" : "en",
    topic: i.topic,
    topic_name: lang === "ms" ? (TOPIC_MS[i.topic] ?? i.topic) : (topicBySlug(i.topic)?.name ?? i.topic),
    title,
    summary: body.summary,
    social_caption: i.social_caption,
    sections: body.sections.filter((s) => s !== prediction),
    /* Null while a prepared draft is waiting for the call. Such an
       insight is never published, so a brand should not meet one — but
       the field is nullable rather than invented, because a label that
       says "sideways" when nobody has decided is a call we did not make. */
    prediction: i.direction
      ? {
          direction: i.direction,
          label: PREDICTION_LABEL[lang][i.direction],
          text: prediction?.text ?? null,
        }
      : null,
    image: presentImage(i, lang),
    published_at: i.published_at,
    updated_at: i.updated_at,
  };
}

/**
 * A teaching guide as brands see it.
 *
 * Unlike an article there is no category label to translate and no story
 * behind it; unlike an insight there is no call. What a guide carries that
 * the others do not is its topic and its position in that topic, because a
 * brand showing guides in the order they arrived would undo the one thing
 * that makes them a learning section rather than a blog.
 *
 * There is deliberately no "written on" date in the payload. A guide stays
 * true, and a date beside correct teaching only invites the reader to judge
 * it as stale. `published_at` and `updated_at` remain, because a brand needs
 * them to sync and to order — they are plumbing, not something to print.
 */
export function presentEducation(g: Guide, lang: Lang) {
  const ms = lang === "ms" && hasMalay(g);
  const body = ms && g.body_ms ? g.body_ms : g.body;
  const topic = educationTopic(g.topic);
  return {
    id: g.id,
    slug: g.slug,
    language: ms ? "ms" : "en",
    topic: g.topic,
    // A guide whose topic has since been removed from TOPICS keeps its slug
    // as the label rather than showing an empty heading.
    topic_name: (lang === "ms" ? topic?.name_ms : topic?.name) ?? g.topic,
    sort_order: g.sort_order,
    title: ms && g.title_ms ? g.title_ms : g.title,
    summary: body.dek,
    sections: body.sections,
    image: presentImage(g, lang),
    published_at: g.published_at,
    updated_at: g.updated_at,
  };
}

/**
 * A wire story as brands see it: our brief and the links to every outlet
 * that carried it, never an outlet's own headline or text. Stories with no
 * brief yet are left out, since there is nothing of ours to show.
 */
export function presentStory(item: FeedItem & { brief_ms?: Brief | null }, lang: Lang) {
  const brief = lang === "ms" && item.brief_ms ? item.brief_ms : item.brief;
  if (!brief) return null;
  return {
    id: item.id,
    language: lang === "ms" && item.brief_ms ? "ms" : "en",
    title: brief.title,
    what_happened: brief.what_happened,
    why_it_matters: brief.why_it_matters,
    gold_impact: brief.gold_impact,
    what_to_watch: brief.what_to_watch,
    impact: item.impact,
    category: item.category,
    instruments: item.assets.map((a) => ({ symbol: a.symbol, direction: a.direction })),
    official: item.official,
    first_seen_at: item.published_at,
    updated_at: item.last_update_at,
    sources: item.sources.map((s) => ({ outlet: s.outlet, url: s.url })),
  };
}

export const SERIES_MS: Record<string, string> = {
  "fed-funds": "Kadar dana Fed (sasaran atas)",
  effr: "Kadar dana Fed efektif",
  "cpi-yoy": "Inflasi CPI (tahun ke tahun)",
  "core-cpi-yoy": "CPI teras (tahun ke tahun)",
  "cpi-mom": "Inflasi CPI (bulan ke bulan)",
  "core-cpi-mom": "CPI teras (bulan ke bulan)",
  unemployment: "Kadar pengangguran",
  nfp: "Gaji bukan ladang (perubahan bulanan)",
  "earnings-yoy": "Purata pendapatan sejam (tahun ke tahun)",
  us2y: "Hasil Perbendaharaan AS 2 tahun",
  us10y: "Hasil Perbendaharaan AS 10 tahun",
  "us10y-real": "Hasil sebenar AS 10 tahun",
  gdp: "Pertumbuhan KDNK (suku ke suku, disetahunkan)",
  "pce-mom": "Inflasi PCE (bulan ke bulan)",
  "pce-yoy": "Inflasi PCE (tahun ke tahun)",
  "core-pce-mom": "PCE teras (bulan ke bulan)",
  "core-pce-yoy": "PCE teras (tahun ke tahun)",
  "ppi-mom": "PPI (bulan ke bulan)",
  "ppi-yoy": "PPI (tahun ke tahun)",
  "core-ppi-mom": "PPI teras (bulan ke bulan)",
  "core-ppi-yoy": "PPI teras (tahun ke tahun)",
};

export const COT_MS: Record<string, string> = {
  gold: "Emas (COMEX)",
  dxy: "Indeks dolar AS (ICE)",
  eur: "Euro (CME)",
  gbp: "Paun British (CME)",
  jpy: "Yen Jepun (CME)",
  chf: "Franc Swiss (CME)",
  aud: "Dolar Australia (CME)",
  cad: "Dolar Kanada (CME)",
  nzd: "Dolar New Zealand (CME)",
};

export const COT_GROUP_MS: Record<string, string> = {
  "Managed money": "Dana terurus",
  "Leveraged funds": "Dana berleveraj",
};

/** The speculative lean on the pair, without "bullish" or "bearish". */
export function leanWord(bias: "Bullish" | "Bearish" | "Flat", lang: Lang): string {
  const words = lang === "ms" ? { Bullish: "naik", Bearish: "turun", Flat: "mendatar" } : { Bullish: "up", Bearish: "down", Flat: "flat" };
  return words[bias];
}
