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
