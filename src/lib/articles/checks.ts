import { claimsIn } from "@/lib/claims";
import { namesUs } from "@/lib/white-label";
import { RISK_DISCLAIMER } from "@/lib/brands/disclaimer";
import { ARTICLE_HEADINGS } from "./write";
import type { Article, ArticleBody } from "./types";

/**
 * The checks an article must pass before it may go out with nobody reading
 * it first.
 *
 * Each check returns the reason in words the desk shows Asri, so a held
 * draft says what to fix rather than only that something failed. Pure: no
 * database, no clock, so the suite can hold every rule in place.
 */

/** Words the house style never uses: direction is shown with ▲/▼, not named. */
export const DIRECTION_WORDS = /\b(bullish|bearish)\b/i;

const PLAIN: Record<"en" | "ms", Record<"bullish" | "bearish", string>> = {
  en: { bullish: "supportive", bearish: "negative" },
  ms: { bullish: "positif", bearish: "negatif" },
};

/**
 * The same text with "bullish" and "bearish" said in plain words, keeping a
 * capital where there was one. The writer is told not to use them, but now
 * and then still does (19 Dec 2026, "moderately bullish" held the 8 AM
 * article), and the house style shows direction with arrows. Pure.
 */
export function plainDirection(text: string, lang: "en" | "ms" = "en"): string {
  return text.replace(/\b(bullish|bearish)\b/gi, (word) => {
    const plain = PLAIN[lang][word.toLowerCase() as "bullish" | "bearish"];
    return word[0] === word[0].toUpperCase() ? plain[0].toUpperCase() + plain.slice(1) : plain;
  });
}

type Wordy = Pick<Article, "title" | "body" | "title_ms" | "body_ms" | "image_alt">;

/** The fields of a draft that change when its direction words are made plain, or null when none do. Pure. */
export function plainDirectionPatch(a: Wordy): Partial<Wordy> | null {
  const body = (b: ArticleBody | null, lang: "en" | "ms"): ArticleBody | null =>
    b ? { dek: plainDirection(b.dek, lang), sections: b.sections.map((s) => ({ heading: s.heading, text: plainDirection(s.text, lang) })) } : b;
  const next: Wordy = {
    title: plainDirection(a.title),
    body: body(a.body, "en") as ArticleBody,
    title_ms: a.title_ms === null ? null : plainDirection(a.title_ms, "ms"),
    body_ms: body(a.body_ms, "ms"),
    image_alt: a.image_alt === null ? null : plainDirection(a.image_alt),
  };
  const patch: Partial<Wordy> = {};
  for (const k of Object.keys(next) as (keyof Wordy)[]) {
    if (JSON.stringify(next[k]) !== JSON.stringify(a[k])) (patch as Record<string, unknown>)[k] = next[k];
  }
  return Object.keys(patch).length > 0 ? patch : null;
}

/** Telling a reader what to trade. Narrative ("investors sold gold") is fine. */
export const TRADE_INSTRUCTION =
  /\bstop[\s-]?loss\b|\btake[\s-]?profit\b|\bentry\s+(price|point|level|zone)\b|\btarget\s+price\b|\b(buy|sell)\s+now\b|\byou\s+(should|could|can|must)\s+(buy|sell|go\s+long|go\s+short)\b/i;

/** Promises and hype a trading reader could take as a promise. */
export const HYPE = /\brisk[\s-]?free\b|\bsure\s+(win|thing|profit)\b|\beasy\s+money\b|\bdouble\s+your\b|\bskyrocket|\bto\s+the\s+moon\b|\bcan(no|')t\s+lose\b/i;

/** Common Malay words that English text almost never uses. */
const MALAY_WORDS = new Set([
  "yang", "dan", "untuk", "dengan", "ini", "itu", "akan", "tidak", "kerana", "telah",
  "dalam", "pada", "oleh", "kepada", "daripada", "juga", "lebih", "selepas", "harga", "emas",
]);

/** True when a text reads as Malay rather than English. */
export function looksMalay(text: string): boolean {
  const words = text.toLowerCase().match(/[a-z]+/g) ?? [];
  if (words.length < 20) return false;
  const hits = words.filter((w) => MALAY_WORDS.has(w)).length;
  return hits / words.length > 0.08;
}

export const LIMITS = { titleMin: 20, titleMax: 90, dekMax: 600, wordsMin: 150, wordsMax: 900 } as const;

/** Every word a reader sees, English and Malay. */
export function articleText(a: Pick<Article, "title" | "body" | "title_ms" | "body_ms" | "image_alt">): string {
  const body = (b: ArticleBody | null) => (b ? [b.dek, ...b.sections.flatMap((s) => [s.heading, s.text])] : []);
  return [a.title, ...body(a.body), a.title_ms ?? "", ...body(a.body_ms), a.image_alt ?? ""].join("\n");
}

export function wordCount(body: ArticleBody): number {
  return [body.dek, ...body.sections.map((s) => s.text)].join(" ").split(/\s+/).filter(Boolean).length;
}

/** Lower-case words of four letters or more: what two headlines about one event share. */
function keywords(title: string): Set<string> {
  return new Set(
    title
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, " ")
      .split(/\s+/)
      .filter((w) => w.length >= 4),
  );
}

/** How alike two headlines are, 0 to 1 (shared keywords over all keywords). */
export function titleSimilarity(a: string, b: string): number {
  const x = keywords(a);
  const y = keywords(b);
  if (x.size === 0 || y.size === 0) return 0;
  let shared = 0;
  for (const w of x) if (y.has(w)) shared += 1;
  return shared / (x.size + y.size - shared);
}

export const DUPLICATE_SIMILARITY = 0.6;

/** Picture sources auto-publish lets out. */
export const NO_AI_PICTURES = new Set(["chart", "wikimedia", "upload"]);

/** Library photos that may go out only inside a picture HQ drew (the thumbnail), never as the bare photo. */
const LIBRARY_PHOTOS = new Set(["unsplash", "pexels"]);
const LIBRARY_HOSTS = /(^|\.)(unsplash\.com|pexels\.com)$/i;

/**
 * Whether auto-publish may use this picture. A bare stock photo hotlinked
 * from Unsplash or Pexels is held, as Asri asked on 18 Dec 2026; a real
 * Unsplash photo inside HQ's own news thumbnail, which he asked for on
 * 19 Dec 2026, is stored by HQ and goes out. Pure.
 */
export function pictureAllowed(source: string | null | undefined, url: string | null | undefined): boolean {
  if (!source || NO_AI_PICTURES.has(source)) return true;
  if (!LIBRARY_PHOTOS.has(source) || !url) return false;
  try {
    return !LIBRARY_HOSTS.test(new URL(url).hostname);
  } catch {
    return false;
  }
}

export type CheckContext = {
  /** Articles published in the last few days, to catch the same story told twice. */
  recent: Pick<Article, "id" | "title" | "story_id">[];
};

export function checkArticle(
  a: Pick<Article, "id" | "title" | "body" | "title_ms" | "body_ms" | "image_alt" | "image_url" | "ms_status" | "story_id" | "status"> &
    Partial<Pick<Article, "image_source">>,
  ctx: CheckContext,
): string[] {
  const reasons: string[] = [];
  const text = articleText(a);

  if (a.status !== "draft") reasons.push("It is not a draft.");
  if (!RISK_DISCLAIMER.en.trim() || !RISK_DISCLAIMER.ms.trim()) reasons.push("The risk disclaimer is missing.");

  // Shape and length.
  if (a.title.length < LIMITS.titleMin || a.title.length > LIMITS.titleMax) {
    reasons.push(`The title is ${a.title.length} characters; it must be ${LIMITS.titleMin} to ${LIMITS.titleMax}.`);
  }
  if (!a.body.dek.trim() || a.body.dek.length > LIMITS.dekMax) reasons.push("The summary is empty or too long.");
  const headings = new Set(a.body.sections.map((s) => s.heading));
  const missing = ARTICLE_HEADINGS.filter((h) => !headings.has(h));
  if (missing.length > 0) reasons.push(`Sections missing: ${missing.join(", ")}.`);
  const words = wordCount(a.body);
  if (words < LIMITS.wordsMin || words > LIMITS.wordsMax) {
    reasons.push(`It runs ${words} words; it must be ${LIMITS.wordsMin} to ${LIMITS.wordsMax}.`);
  }

  // What every brand needs with it.
  if (!a.image_url) reasons.push("It has no picture.");
  // No AI drawings and no bare stock photos go out on their own (Asri, 18 Dec
  // 2026): only HQ's gold chart, card or thumbnail, an official photo, or his upload.
  else if (!pictureAllowed(a.image_source, a.image_url)) {
    reasons.push("Its picture is an AI drawing or a stock photo; it needs the gold chart or an official photo.");
  }
  // Articles are published in English (Asri, 18 Dec 2026). A Malay copy is
  // made for brands that ask /api/v1/ms, but a missing one never holds an
  // article back; one that exists is still scanned below.
  const english = [a.title, a.body.dek, ...a.body.sections.map((s) => s.text)].join(" ");
  if (looksMalay(english)) reasons.push("The article is not in English.");

  // House rules.
  const direction = text.match(DIRECTION_WORDS);
  if (direction) reasons.push(`It uses "${direction[0]}"; the house style shows direction with ▲/▼.`);
  if (namesUs(text)) reasons.push("It names us or one of our brands.");
  const claims = claimsIn(text);
  if (claims.length > 0) reasons.push(`It makes a performance claim: ${claims.join(", ")}.`);
  const instruction = text.match(TRADE_INSTRUCTION);
  if (instruction) reasons.push(`It tells the reader what to trade: "${instruction[0]}".`);
  const hype = text.match(HYPE);
  if (hype) reasons.push(`It uses hype a reader could take as a promise: "${hype[0]}".`);
  if (text.includes("—")) reasons.push("It contains an em dash.");

  // The same story told twice.
  for (const other of ctx.recent) {
    if (other.id === a.id) continue;
    if (a.story_id && other.story_id === a.story_id) {
      reasons.push("An article on this story is already published.");
      break;
    }
    if (titleSimilarity(a.title, other.title) >= DUPLICATE_SIMILARITY) {
      reasons.push(`It reads like one already published: "${other.title}".`);
      break;
    }
  }

  return reasons;
}
