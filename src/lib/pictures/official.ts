/**
 * Official US government photos for articles about people and institutions.
 *
 * Asri wants pictures that look like the news, not AI renders, and the
 * outlets' own photos are licensed from agencies and cannot be copied. Work
 * made by US federal employees is in the public domain, so official photos
 * of the Federal Reserve, the White House and the Treasury can be used and
 * credited. They are found on Wikimedia Commons, which records each file's
 * licence, and only a file Commons marks as public domain AND as US
 * government work is taken. Anything else is refused and the article falls
 * back to its chart.
 */

const UA = "SagaXTerminal/1.0 (https://sagaxventures.com; hello@sagaxventures.com)";

export type Institution = "fed" | "white-house" | "treasury";

/** What to search Commons for, per institution: buildings and rooms, not faces first. */
export const OFFICIAL_QUERIES: Record<Institution, string[]> = {
  fed: ["Federal Reserve Board Eccles Building", "Federal Open Market Committee meeting", "Federal Reserve press conference"],
  "white-house": ["White House north portico", "White House exterior", "White House Oval Office"],
  treasury: ["Treasury Building Washington", "United States Department of the Treasury"],
};

/**
 * Which institution a story is about, from its words. Null when it is about
 * prices, data or the world rather than one of these three: those get a chart.
 */
export function institutionFor(text: string): Institution | null {
  if (/\b(fed|federal reserve|fomc|powell|rate decision|fed chair|fed governor)\b/i.test(text)) return "fed";
  if (/\b(treasury|bessent|treasury secretary)\b/i.test(text)) return "treasury";
  if (/\b(white house|president trump|trump|tariffs?|executive order)\b/i.test(text)) return "white-house";
  return null;
}

/** Public domain as Commons records it. */
const PUBLIC_DOMAIN = /^(public domain|pd\b)/i;
/** Made by the US government, as Commons records it in categories, author or credit. */
const US_GOVERNMENT =
  /PD[- ]?US[- ]?Gov|PD US Government|United States government|U\.?S\.? government|federal reserve|white house|department of the treasury|U\.?S\.? Treasury/i;

function stripTags(html: string): string {
  return html.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
}

export type OfficialPhoto = { url: string; credit: string; link: string };

/** The usable photos in a Commons answer, best first. Pure, so the licence rule is tested. */
export function parseOfficial(body: unknown): OfficialPhoto[] {
  const pages = (body as { query?: { pages?: Record<string, unknown> } })?.query?.pages;
  if (!pages || typeof pages !== "object") return [];
  const list = Object.values(pages) as Record<string, unknown>[];
  list.sort((a, b) => Number(a.index ?? 0) - Number(b.index ?? 0));
  const out: OfficialPhoto[] = [];
  for (const p of list) {
    const info = (p.imageinfo as Record<string, unknown>[] | undefined)?.[0];
    if (!info) continue;
    const meta = (info.extmetadata ?? {}) as Record<string, { value?: string }>;
    const field = (k: string) => stripTags(meta[k]?.value ?? "");
    const licence = field("LicenseShortName");
    const provenance = [field("Categories"), field("Artist"), field("Credit"), field("UsageTerms"), field("License")].join(" | ");
    const url = typeof info.thumburl === "string" ? info.thumburl : "";
    const page = typeof info.descriptionurl === "string" ? info.descriptionurl : "";
    const width = Number(info.thumbwidth ?? 0);
    const height = Number(info.thumbheight ?? 0);
    if (!PUBLIC_DOMAIN.test(licence) || !US_GOVERNMENT.test(provenance)) continue;
    if (!url.startsWith("https://upload.wikimedia.org/") || !page.startsWith("https://commons.wikimedia.org/")) continue;
    // Landscape only: a portrait cropped to 16:9 loses its subject.
    if (!width || !height || width / height < 1.2 || width < 900) continue;
    const artist = field("Artist").slice(0, 80);
    out.push({
      url,
      credit: `${artist || "US government"} / Wikimedia Commons, public domain`,
      link: page,
    });
  }
  return out;
}

/** An official photo for this institution, or null. Never throws. */
export async function findOfficialPhoto(who: Institution, seed = 0): Promise<OfficialPhoto | null> {
  const queries = OFFICIAL_QUERIES[who];
  // Rotate the starting query so the same building is not on every article.
  for (let i = 0; i < queries.length; i += 1) {
    const q = queries[(seed + i) % queries.length];
    const params = new URLSearchParams({
      action: "query",
      format: "json",
      generator: "search",
      gsrsearch: `filetype:bitmap ${q}`,
      gsrnamespace: "6",
      gsrlimit: "12",
      prop: "imageinfo",
      iiprop: "url|extmetadata|size",
      iiurlwidth: "1344",
      origin: "*",
    });
    try {
      const r = await fetch(`https://commons.wikimedia.org/w/api.php?${params}`, {
        headers: { "User-Agent": UA },
        signal: AbortSignal.timeout(10_000),
        cache: "no-store",
      });
      if (!r.ok) continue;
      const found = parseOfficial(await r.json());
      if (found.length > 0) return found[seed % found.length];
    } catch (error) {
      console.error("pictures: Commons search failed", error);
    }
  }
  return null;
}

// ---- Free photos for any story ---------------------------------------------
//
// Asri wants the picture to show what the article is about: the ships in the
// Strait of Hormuz, the Bank of Japan's building (18 Dec 2026). Beyond the
// three US institutions above, a story's subject is matched to a few Commons
// searches, and a photo is taken only when Commons records a licence that
// lets a business reuse it, as is, on a card with its credit: public domain,
// CC0 or CC BY. Share-alike, non-commercial and no-derivatives licences are
// refused, and so is anything credited to a news agency. When nothing fits,
// the article keeps HQ's own chart or card.

export type Topic = { key: string; label: string; queries: string[] };

/** Story subjects with a fitting free photo, most specific first. */
export const TOPICS: { key: string; label: string; match: RegExp; queries: string[] }[] = [
  {
    key: "hormuz",
    label: "the Strait of Hormuz",
    match: /\b(hormuz|persian gulf|gulf of oman|tanker (?:strikes?|attacks?|seizures?))\b/i,
    queries: ["Strait of Hormuz US Navy", "aircraft carrier Strait of Hormuz", "oil tanker Persian Gulf"],
  },
  {
    key: "red-sea",
    label: "Red Sea shipping",
    match: /\b(red sea|houthis?|bab[- ]el[- ]mandeb|suez)\b/i,
    queries: ["Red Sea US Navy destroyer", "Bab-el-Mandeb strait ship"],
  },
  { key: "boj", label: "the Bank of Japan", match: /\b(boj|bank of japan|ueda)\b/i, queries: ["Bank of Japan headquarters Tokyo", "Bank of Japan building"] },
  { key: "ecb", label: "the European Central Bank", match: /\b(ecb|european central bank|lagarde)\b/i, queries: ["European Central Bank Frankfurt building", "European Central Bank headquarters"] },
  { key: "boe", label: "the Bank of England", match: /\b(boe|bank of england|bailey)\b/i, queries: ["Bank of England building London", "Bank of England Threadneedle Street"] },
  { key: "pboc", label: "the People's Bank of China", match: /\b(pboc|people'?s bank of china)\b/i, queries: ["People's Bank of China building Beijing"] },
  { key: "snb", label: "the Swiss National Bank", match: /\b(snb|swiss national bank)\b/i, queries: ["Swiss National Bank building Bern"] },
  { key: "rba", label: "the Reserve Bank of Australia", match: /\b(rba|reserve bank of australia)\b/i, queries: ["Reserve Bank of Australia building Sydney"] },
  { key: "fed", label: "the Federal Reserve", match: /\b(fed|federal reserve|fomc|powell|fed chair|fed governor)\b/i, queries: OFFICIAL_QUERIES.fed },
  { key: "treasury", label: "the US Treasury", match: /\b(treasury|bessent|treasury secretary)\b/i, queries: OFFICIAL_QUERIES.treasury },
  {
    key: "white-house",
    label: "the White House",
    match: /\b(white house|president trump|trump|tariffs?|executive order)\b/i,
    queries: OFFICIAL_QUERIES["white-house"],
  },
  { key: "opec", label: "OPEC", match: /\b(opec\+?|saudi aramco)\b/i, queries: ["OPEC headquarters Vienna", "oil tanker at sea"] },
  { key: "oil", label: "oil shipping", match: /\b(crude|petroleum|petrochemicals?|brent|wti|oil (?:prices?|supply|output|exports?|sanctions|and petrochemicals?)|iran(?:ian)? oil)\b/i, queries: ["oil tanker at sea", "oil refinery"] },
];

/** The subject a story's words point to, or null (prices, data, the world in general). Pure. */
export function topicFor(text: string): Topic | null {
  const t = TOPICS.find((x) => x.match.test(text));
  return t ? { key: t.key, label: t.label, queries: t.queries } : null;
}

/** Licences a business may reuse with credit, as Commons names them. */
const FREE_LICENCE = /^(public domain|pd\b|cc0|cc[- ]by(?![- ]?(sa|nc|nd))[- ]?\d(\.\d)?$|cc[- ]by$)/i;
/** News agencies and photo libraries never go on a card, whatever Commons says. */
const AGENCY = /\b(reuters|associated press|\bAP photo|afp|agence france|getty|epa|xinhua|anadolu|al jazeera|bloomberg|shutterstock|alamy)\b/i;

/** The licence as a short label for the credit line. Pure. */
export function licenceLabel(licence: string): string {
  if (/^(public domain|pd\b)/i.test(licence)) return "public domain";
  if (/^cc0/i.test(licence)) return "CC0";
  return licence.replace(/\s+/g, " ").trim().toUpperCase().replace(/^CC[- ]BY/, "CC BY");
}

/** The photos in a Commons answer that may go on a card, best first. Pure, so the licence rule is tested. */
export function parseFreePhotos(body: unknown): OfficialPhoto[] {
  const pages = (body as { query?: { pages?: Record<string, unknown> } })?.query?.pages;
  if (!pages || typeof pages !== "object") return [];
  const list = Object.values(pages) as Record<string, unknown>[];
  list.sort((a, b) => Number(a.index ?? 0) - Number(b.index ?? 0));
  const out: OfficialPhoto[] = [];
  for (const p of list) {
    const info = (p.imageinfo as Record<string, unknown>[] | undefined)?.[0];
    if (!info) continue;
    const meta = (info.extmetadata ?? {}) as Record<string, { value?: string }>;
    const field = (k: string) => stripTags(meta[k]?.value ?? "");
    const licence = field("LicenseShortName");
    const who = [field("Artist"), field("Credit"), field("ImageDescription").slice(0, 300)].join(" | ");
    const url = typeof info.thumburl === "string" ? info.thumburl : "";
    const page = typeof info.descriptionurl === "string" ? info.descriptionurl : "";
    const width = Number(info.thumbwidth ?? 0);
    const height = Number(info.thumbheight ?? 0);
    if (!FREE_LICENCE.test(licence) || AGENCY.test(who)) continue;
    if (!url.startsWith("https://upload.wikimedia.org/") || !page.startsWith("https://commons.wikimedia.org/")) continue;
    if (!/\.(jpe?g|png)$/i.test(new URL(url).pathname)) continue;
    // Landscape only: a portrait cropped to 16:9 loses its subject.
    if (!width || !height || width / height < 1.2 || width < 900) continue;
    const artist = field("Artist").slice(0, 80) || "Unknown author";
    out.push({ url, credit: `${artist} / Wikimedia Commons, ${licenceLabel(licence)}`, link: page });
  }
  return out;
}

/** A free photo of what the story is about, or null. Never throws. */
export async function findTopicPhoto(text: string, seed = 0): Promise<(OfficialPhoto & { topic: Topic }) | null> {
  const topic = topicFor(text);
  if (!topic) return null;
  for (let i = 0; i < topic.queries.length; i += 1) {
    const q = topic.queries[(seed + i) % topic.queries.length];
    const params = new URLSearchParams({
      action: "query",
      format: "json",
      generator: "search",
      gsrsearch: `filetype:bitmap ${q}`,
      gsrnamespace: "6",
      gsrlimit: "15",
      prop: "imageinfo",
      iiprop: "url|extmetadata|size",
      iiurlwidth: "1600",
      origin: "*",
    });
    try {
      const r = await fetch(`https://commons.wikimedia.org/w/api.php?${params}`, {
        headers: { "User-Agent": UA },
        signal: AbortSignal.timeout(10_000),
        cache: "no-store",
      });
      if (!r.ok) continue;
      const found = parseFreePhotos(await r.json());
      if (found.length > 0) return { ...found[seed % found.length], topic };
    } catch (error) {
      console.error("pictures: Commons search failed", error);
    }
  }
  return null;
}
