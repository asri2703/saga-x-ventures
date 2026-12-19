import { serviceClient } from "@/lib/supabase";
import type { ArticleBody, ArticleCategory } from "@/lib/articles/types";
import { parseUnsplashList } from "@/lib/terminal/images";
import { topicFor } from "./official";
import type { ThumbGold, ThumbText } from "./thumbnail";

/**
 * What goes on an article's thumbnail (thumbnail.tsx): the words, and a
 * real photo of the story's subject from Unsplash, which Asri asked for on
 * 19 Dec 2026 ("gambar real kapal ... dalam splash"). Unsplash photos are
 * free for commercial use; HQ already searches Unsplash with its own key for
 * the terminal, so no new key or setting is needed. The photographer is
 * credited on the picture and in its caption, and Unsplash is told the photo
 * was used, as its API guidelines ask.
 */

/** Unsplash searches per story subject: the thing itself, calm, no logos. */
export const PHOTO_QUERIES: Record<string, string[]> = {
  hormuz: ["oil tanker at sea", "tanker ship ocean"],
  "red-sea": ["container ship at sea", "cargo ship ocean"],
  boj: ["Tokyo skyline night", "Tokyo city"],
  ecb: ["Frankfurt skyline", "Frankfurt city"],
  boe: ["London city skyline", "London financial district"],
  pboc: ["Beijing skyline", "Beijing city"],
  snb: ["Zurich city", "Swiss franc"],
  rba: ["Sydney skyline", "Sydney city"],
  fed: ["Federal Reserve building", "Washington DC Capitol"],
  treasury: ["US Capitol building", "Washington DC Capitol"],
  "white-house": ["White House Washington", "US Capitol building"],
  opec: ["oil refinery", "oil pump jack"],
  oil: ["oil tanker at sea", "oil refinery night"],
};

/** When the story has no clear subject: a photo for its section. */
export const CATEGORY_QUERIES: Record<ArticleCategory, string[]> = {
  gold: ["gold bars", "gold bullion"],
  currencies: ["currency banknotes", "US dollar bills"],
  economy: ["Wall Street New York", "New York financial district"],
  "central-banks": ["bank building columns", "Washington DC Capitol"],
  geopolitics: ["world map", "globe at night"],
  trade: ["container port cranes", "shipping containers port"],
  energy: ["oil refinery", "oil tanker at sea"],
};

/** The searches for this story, its subject first, then its section. Pure. */
export function photoQueries(text: string, category: ArticleCategory): string[] {
  const topic = topicFor(text);
  return [...(topic ? (PHOTO_QUERIES[topic.key] ?? []) : []), ...(CATEGORY_QUERIES[category] ?? CATEGORY_QUERIES.gold)];
}

export type FoundPhoto = { url: string; credit: string; link: string; source: "unsplash" };

/**
 * A real Unsplash photo for the first search that has one. The seed varies
 * which result is taken, so the same subject does not always get the same
 * photo. Null without the key or a result. Never throws.
 */
export async function findUnsplashPhoto(queries: string[], key: string | undefined, seed = 0): Promise<FoundPhoto | null> {
  if (!key) return null;
  for (const query of queries) {
    try {
      const params = new URLSearchParams({ query, orientation: "landscape", per_page: "10", content_filter: "high" });
      const r = await fetch(`https://api.unsplash.com/search/photos?${params}`, {
        headers: { Authorization: `Client-ID ${key}`, "Accept-Version": "v1" },
        signal: AbortSignal.timeout(10_000),
        cache: "no-store",
      });
      if (!r.ok) continue;
      const hits = parseUnsplashList(await r.json());
      if (hits.length === 0) continue;
      const hit = hits[seed % hits.length];
      if (hit.downloadLocation.startsWith("https://api.unsplash.com/")) {
        fetch(hit.downloadLocation, { headers: { Authorization: `Client-ID ${key}` }, signal: AbortSignal.timeout(5_000) }).catch(() => undefined);
      }
      // Cropped by Unsplash to the thumbnail's own 16:9 size.
      const url = hit.url.replace("w=1200&h=675", "w=1600&h=900");
      return { url, credit: hit.credit, link: hit.link, source: "unsplash" };
    } catch (error) {
      console.error("pictures: Unsplash search failed", error instanceof Error ? error.message : "");
    }
  }
  return null;
}

const UA = "SagaXTerminal/1.0 (https://sagaxventures.com; hello@sagaxventures.com)";
const PHOTO_HOSTS = new Set(["images.unsplash.com", "upload.wikimedia.org"]);

/** A photo's bytes as a data address for the renderer, or null. Only the two libraries' own hosts. */
export async function photoDataUri(url: string): Promise<string | null> {
  try {
    if (!PHOTO_HOSTS.has(new URL(url).hostname)) return null;
    const r = await fetch(url, { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(15_000), cache: "no-store" });
    if (!r.ok) return null;
    const type = r.headers.get("content-type")?.split(";")[0]?.trim() ?? "";
    if (type !== "image/jpeg" && type !== "image/png") return null;
    const bytes = Buffer.from(await r.arrayBuffer());
    if (bytes.byteLength > 6_000_000) return null;
    return `data:${type};base64,${bytes.toString("base64")}`;
  } catch {
    return null;
  }
}

/** The brand name for the top left: the only brand, or none when several share the picture. */
export async function brandName(): Promise<string | null> {
  try {
    const { data, error } = await serviceClient().from("brands").select("name").limit(2);
    if (error || !data || data.length !== 1) return null;
    const name = String((data[0] as { name: string }).name ?? "").trim();
    return name || null;
  } catch {
    return null;
  }
}

// ---- Words ------------------------------------------------------------------

const KEYWORD: Record<ArticleCategory, string> = {
  gold: "GOLD",
  currencies: "FX",
  economy: "DATA",
  "central-banks": "RATES",
  geopolitics: "RISK",
  trade: "TRADE",
  energy: "OIL",
};

const GOLD_WORDS: Record<ThumbGold, string> = { up: "Gold may firm", down: "Gold may ease", flat: "Gold mixed" };

function clipWords(text: string, max: number): string {
  const words = text.replace(/\s+/g, " ").trim().split(" ");
  let out = "";
  for (const w of words) {
    const next = out ? `${out} ${w}` : w;
    if ([...next].length > max) break;
    out = next;
  }
  return out || [...text].slice(0, max).join("");
}

/** The thumbnail's words without a model: the title's start, the section's word, gold's direction. Pure. */
export function thumbTextFrom(title: string, category: ArticleCategory, gold: ThumbGold): ThumbText {
  return { line1: clipWords(title.replace(/[;:,.]+.*$/, ""), 28), keyword: KEYWORD[category] ?? "GOLD", gold, goldWords: GOLD_WORDS[gold] };
}

const THUMB_PROMPT = `You write the words for a 16:9 news thumbnail about a markets article for gold and FX traders. Use only what the article says. Reply with JSON only:
{"line1": "...", "keyword": "...", "gold": "up|down|flat", "gold_words": "..."}
- line1: the story in at most 26 characters, title case, like "US Tightens Iran Oil" or "Fed Holds, Signals".
- keyword: the one word (two at most) that carries the story, at most 12 characters, capitals, like "SANCTIONS", "RATE CUT", "PPI".
- gold: what the article says this means for gold (XAUUSD).
- gold_words: at most 18 characters on that, like "Gold may firm" or "Gold may ease".
Never write bullish or bearish, buy or sell, or a price target. Never name a company, a brand or a news outlet.`;

/** Reads the model's answer; null unless every field is there and none breaks the house rules. Pure. */
export function parseThumbReply(text: string): ThumbText | null {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end <= start) return null;
  let raw: Record<string, unknown>;
  try {
    raw = JSON.parse(text.slice(start, end + 1)) as Record<string, unknown>;
  } catch {
    return null;
  }
  const str = (v: unknown) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim() : "");
  const gold = raw.gold === "up" || raw.gold === "down" || raw.gold === "flat" ? raw.gold : null;
  const out: ThumbText = { line1: str(raw.line1), keyword: str(raw.keyword).toUpperCase(), gold: gold ?? "flat", goldWords: str(raw.gold_words) };
  if (!gold || !out.line1 || !out.keyword || !out.goldWords) return null;
  if ([...out.line1].length > 30 || [...out.keyword].length > 14 || [...out.goldWords].length > 22) return null;
  if (/\b(bullish|bearish|buy|sell|long|short|target)\b/i.test([out.line1, out.keyword, out.goldWords].join(" "))) return null;
  return out;
}

export const THUMB_MODEL = "claude-haiku-5-5";

/** Thumbnail words from a small model, or null. Never throws. */
export async function summariseForThumb(
  a: { title: string; body: ArticleBody },
  apiKey: string | undefined,
): Promise<ThumbText | null> {
  if (!apiKey) return null;
  try {
    const r = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "content-type": "application/json", "x-api-key": apiKey, "anthropic-version": "2023-06-01" },
      body: JSON.stringify({
        model: THUMB_MODEL,
        max_tokens: 200,
        system: THUMB_PROMPT,
        messages: [{ role: "user", content: [a.title, a.body.dek, ...a.body.sections.map((s) => `${s.heading}: ${s.text}`)].join("\n\n").slice(0, 6000) }],
      }),
      signal: AbortSignal.timeout(20_000),
    });
    if (!r.ok) return null;
    const body = (await r.json()) as { content?: { type: string; text?: string }[] };
    const text = (body.content ?? [])
      .filter((c) => c.type === "text" && typeof c.text === "string")
      .map((c) => c.text as string)
      .join("");
    return parseThumbReply(text);
  } catch {
    return null;
  }
}
