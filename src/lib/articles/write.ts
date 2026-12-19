import type { ArticleBody } from "./types";

/**
 * Writes a members' article in English from one wire story: our brief, every
 * outlet's headline, the instrument moves the screen named and the releases
 * coming up. Sonnet also writes the illustration's prompt so the picture
 * matches the piece. Facts come only from what it is given.
 */

export const ARTICLE_MODEL = "claude-sonnet-5-5";

export const ARTICLE_HEADINGS = ["What happened", "Why it matters", "What it means for gold and FX", "What to watch"] as const;

export type StoryInput = {
  headline: string;
  publishedAt: string;
  impact: string;
  brief: { title: string; what_happened: string; why_it_matters: string; gold_impact: string; what_to_watch: string } | null;
  summary: string | null;
  /** Every outlet that carried it: "Al Jazeera: Israeli strike on ...". */
  sources: string[];
  /** The screen's moves, e.g. "XAUUSD up, USDJPY down". */
  moves: string;
  /** Releases in the next week, e.g. "Jobs report (NFP), Fri 4 Dec, 21:30 MYT". */
  upcoming: string[];
};

export const ARTICLE_PROMPT = `You write market news articles for traders of gold (XAUUSD) and the major currency pairs. Several trading brands publish them under their own names, so never name a company, a brand or a person behind the article. Write in clear, plain English that a busy trader reads in two minutes.

You are given MATERIAL about one news story: our brief, the headline from every outlet that carried it, the instrument moves our screen expects, and the economic releases coming up this week.

Write one article with these sections, in this order, with exactly these headings:
1. "What happened"
2. "Why it matters"
3. "What it means for gold and FX"
4. "What to watch"

Rules:
- Use facts from the MATERIAL only. Do not invent numbers, prices, quotes, names or events. If the MATERIAL does not say it, do not write it.
- Name the outlets you draw on, for example "according to Al Jazeera".
- Explain the mechanism (risk appetite, rates, the dollar, oil, safe-haven demand). No certain forecasts.
- No trading instructions: no buy, sell, entry, stop loss or target.
- Two to four sentences per section. One idea per sentence. Active voice.
- No em dashes, no emoji, no empty openers or closers, no hype words.
- Never write "bullish" or "bearish". Say what it means in plain words, for example "support for gold", "a lift", "pressure on gold" or "weigh on the dollar".

For the picture, write image_prompt: one photorealistic 3D scene of the story's theme with a clear focal point, a sense of place and depth, and several layered elements that tell the story at a glance. Describe real-looking materials and light. Show a calm, representative scene, never the real event itself (no damage, fire or attacks). Real places and buildings are fine when they fit (for example the White House exterior, the US Capitol, a container port, an oil refinery, a central bank's facade, a trading screen glow). Use symbolic objects (gold bars, shipping containers, tankers, scales, currency coins without markings). No identifiable people or faces, no real public figures, no logos, no flags with text, no letters or numbers in the image, no violence or victims. image_alt describes the picture in one English sentence.

Reply with JSON only:
{"title": "headline under 90 characters", "dek": "two-sentence summary", "sections": [{"heading": "...", "text": "..."}], "image_prompt": "...", "image_alt": "..."}`;

export function articleMessage(s: StoryInput): string {
  const lines = ["MATERIAL:", `Original headline: ${s.headline}`, `Published: ${s.publishedAt}`, `Impact: ${s.impact}`];
  if (s.brief) {
    lines.push(
      `Our brief: ${s.brief.title}`,
      `What happened: ${s.brief.what_happened}`,
      `Why it matters: ${s.brief.why_it_matters}`,
      `Gold impact: ${s.brief.gold_impact}`,
      `What to watch: ${s.brief.what_to_watch}`,
    );
  } else if (s.summary) {
    lines.push(`Summary: ${s.summary}`);
  }
  lines.push("", "Outlets that carried it:", ...(s.sources.length ? s.sources.map((x) => `- ${x}`) : ["- (none)"]));
  lines.push("", `Expected moves: ${s.moves || "none"}`);
  lines.push("", "Releases this week:", ...(s.upcoming.length ? s.upcoming.map((x) => `- ${x}`) : ["- (none)"]));
  return lines.join("\n");
}

export type ParsedArticle = { title: string; body: ArticleBody; imagePrompt: string; imageAlt: string } | null;

/** Reads the model's answer; null unless it is a whole article with all four sections and a picture prompt. */
export function parseArticleReply(text: string): ParsedArticle {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end <= start) return null;
  let raw: Record<string, unknown>;
  try {
    raw = JSON.parse(text.slice(start, end + 1)) as Record<string, unknown>;
  } catch {
    return null;
  }
  const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
  const title = str(raw.title, 140);
  const dek = str(raw.dek, 600);
  const imagePrompt = str(raw.image_prompt, 1200);
  const imageAlt = str(raw.image_alt, 300);
  if (!title || !dek || !imagePrompt || !Array.isArray(raw.sections)) return null;
  const sections = (raw.sections as Record<string, unknown>[])
    .map((s) => ({ heading: str(s?.heading, 80), text: str(s?.text, 2000) }))
    .filter((s) => s.heading && s.text);
  const headings = new Set(sections.map((s) => s.heading));
  if (!ARTICLE_HEADINGS.every((h) => headings.has(h))) return null;
  return { title, body: { dek, sections }, imagePrompt, imageAlt: imageAlt || title };
}

export async function writeArticle(story: StoryInput, apiKey: string, model = ARTICLE_MODEL): Promise<ParsedArticle> {
  const r = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "content-type": "application/json", "x-api-key": apiKey, "anthropic-version": "2023-06-01" },
    body: JSON.stringify({
      model,
      max_tokens: 2500,
      system: [{ type: "text", text: ARTICLE_PROMPT, cache_control: { type: "ephemeral" } }],
      messages: [{ role: "user", content: articleMessage(story) }],
    }),
    signal: AbortSignal.timeout(90_000),
  });
  if (!r.ok) throw new Error(`Anthropic answered ${r.status}`);
  const body = (await r.json()) as { content?: { type: string; text?: string }[] };
  const text = (body.content ?? [])
    .filter((c) => c.type === "text" && typeof c.text === "string")
    .map((c) => c.text as string)
    .join("");
  return parseArticleReply(text);
}
