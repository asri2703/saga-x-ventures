import { contextText, type InsightContext } from "./context";
import type { Direction, InsightBody, Language } from "./topics";

/**
 * Writes an insight: Asri gives the topic and the call on gold, Sonnet writes
 * the article around it from HQ's data. The call stays as given; the writer
 * explains it as "our analysis", names what could prove it wrong, and may
 * state only numbers that are in the data it was given. The call itself goes
 * last, as the Market prediction, which the page shows in a box: readers who
 * only want the direction find it without reading the rest.
 *
 * A draft the sweep prepares when a release lands starts the other way
 * round: the article is written first, with no direction anywhere in it,
 * and the prediction is added by `writePrediction` once Asri has read the
 * data and made the call.
 */

export const INSIGHT_MODEL = "claude-sonnet-5-5";

export const HEADINGS = {
  en: ["What the data says", "What the market expects", "What the news is saying", "Smart money", "Risks to this view", "What to watch", "Market prediction"],
  ms: ["Apa kata data", "Jangkaan pasaran", "Apa kata berita", "Smart money", "Risiko pandangan ini", "Apa perlu diperhati", "Ramalan pasaran"],
} as const;

/** The section the page lifts into the prediction box; older drafts used "Our call". */
export const PREDICTION_HEADINGS = ["Market prediction", "Ramalan pasaran", "Our call", "Pandangan kami"];

export function isPredictionHeading(heading: string): boolean {
  return PREDICTION_HEADINGS.includes(heading.trim());
}

const LANG = {
  ms: "Bahasa Melayu (Malaysian, natural and clear; keep market terms like NFP, CPI, Fed, yield in English)",
  en: "plain English",
} as const;

/**
 * `withCall` is the difference between the two ways an insight starts.
 *
 * Asri writing one himself gives the direction first, so the article is
 * written around it and ends with the prediction box. A draft the sweep
 * prepares the moment a release lands has no direction yet — and the
 * prediction section is left out of the brief entirely rather than asked
 * for and left blank. A writer given a heading fills it, and a direction
 * this writer invented would reach brands as Asri's call.
 */
export function insightPrompt(language: Language, withCall: boolean): string {
  const lang = LANG[language];
  const count = withCall ? 7 : 6;
  const headings = HEADINGS[language]
    .slice(0, count)
    .map((h, i) => `${i + 1}. "${h}"`)
    .join("\n");
  const source = withCall
    ? "(official releases, our own estimates, the next release time, the Fed's lean, the news wire and CFTC positioning) and OUR CALL on gold"
    : "(official releases, our own estimates, the next release time, the Fed's lean, the news wire and CFTC positioning)";
  return `You write market insights for traders of gold (XAUUSD) and the major forex pairs. Several trading brands publish them under their own names. Write in ${lang}.

You get a block of DATA from HQ ${source}. Write as the analysis team: "we", "our analysis". Never name a company, a brand, the analyst or any person on the team.

Write one article with these sections, in this order and with exactly these headings:
${headings}

Rules:
- Every number, date and fact must come from DATA. Never invent figures, forecasts, consensus numbers, prices, quotes or events. If something is not in DATA, do not mention it.
- A figure marked "our own estimate" was worked out here from the official history. It is not the market consensus: call it "our own estimate", never "consensus", and never attach a company name to it.
${
  withCall
    ? `- Keep the call exactly as given, and explain it with the data. Never change or soften it.
- Where the data points the other way, say so plainly in "${HEADINGS[language][4]}". Do not hide it.
- "${HEADINGS[language][6]}" comes last and is short: one sentence that states the direction for gold plainly (up, down or sideways), then one sentence with the main reason. A reader who reads only this section must know the direction.
- Price levels, entries or targets appear only if OUR NOTES give them; repeat them exactly, never add new ones.`
    : `- Report what the data shows. Do not state, hint at or lean towards a direction for gold: that judgement is made by a person, and it is added to this article later.
- Where the data points both ways, say so plainly in "${HEADINGS[language][4]}". Do not resolve it.
- Never give price levels, entries or targets.
- Do not write a closing section, a verdict or a summary of your own. The article ends at "${HEADINGS[language][5]}".`
}
- Never use the words "bullish" or "bearish"; say up, down or sideways.
- Times are Malaysia time.
- Short paragraphs, two to four sentences each section. No bullet lists, no emojis, no hype.

Reply with JSON only:
{"title": "under 90 characters", "summary": "${withCall ? "two sentences: the call and the main reason" : "two sentences on what this release showed, with no direction for gold"}", "sections": [{"heading": "...", "text": "..."}]}`;
}

/**
 * The one section a prepared draft is missing, written once Asri gives the
 * direction. The rest of the article is already on the page and is not
 * rewritten: a call does not change what the data said.
 */
export function predictionPrompt(language: Language, direction: Direction, notes: string | null): string {
  const heading = HEADINGS[language][6];
  return `You write the closing section of a market insight for traders of gold (XAUUSD), in ${LANG[language]}.

OUR CALL ON GOLD: ${CALL_WORD[direction]}
OUR NOTES: ${notes?.trim() || "(none)"}

You get the article as written from HQ's data, and the call above. Write only the section "${heading}".

Rules:
- Keep the call exactly as given. Never change it, soften it or hedge it.
- Two sentences. The first states the direction for gold plainly (up, down or sideways); the second gives the main reason, drawn from the article.
- Every figure must already appear in the article. Invent nothing.
- Price levels, entries or targets appear only if OUR NOTES give them; repeat them exactly, never add new ones.
- Never use the words "bullish" or "bearish"; say up, down or sideways.
- No heading in the text, no bullet lists, no emojis, no hype.

Reply with JSON only:
{"text": "the two sentences"}`;
}

const CALL_WORD = { up: "UP (gold higher)", down: "DOWN (gold lower)", flat: "SIDEWAYS (no clear direction)" } as const;

export function insightMessage(ctx: InsightContext): string {
  return `DATA:\n${contextText(ctx)}`;
}

export type ParsedInsight = { title: string; body: InsightBody } | null;

/**
 * Reads the model's answer; null when it is not usable as an article.
 *
 * `withCall` decides what "usable" means. With a call in hand the
 * prediction section must be there, because the page's box has nothing to
 * show without it. Without one it must not be: a prepared draft that
 * already states a direction has made Asri's call for him.
 */
export function parseInsightReply(text: string, language: Language, withCall: boolean): ParsedInsight {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end <= start) return null;
  let raw: Record<string, unknown>;
  try {
    raw = JSON.parse(text.slice(start, end + 1)) as Record<string, unknown>;
  } catch {
    return null;
  }
  const title = typeof raw.title === "string" ? raw.title.trim().slice(0, 140) : "";
  const summary = typeof raw.summary === "string" ? raw.summary.trim().slice(0, 600) : "";
  if (!title || !summary || !Array.isArray(raw.sections)) return null;
  const sections = (raw.sections as Record<string, unknown>[])
    .map((s) => ({
      heading: typeof s?.heading === "string" ? s.heading.trim().slice(0, 80) : "",
      text: typeof s?.text === "string" ? s.text.trim().slice(0, 2000) : "",
    }))
    .filter((s) => s.heading && s.text);
  const hasPrediction = sections.some((s) => isPredictionHeading(s.heading));
  // The call must be there, under its own heading — or, when there is no
  // call yet, must not be there at all.
  if (withCall && !hasPrediction) return null;
  if (!withCall && hasPrediction) return null;
  if (sections.length === 0) return null;
  return { title, body: { summary, sections } };
}

/** Reads the answer to `predictionPrompt`; null when it is not usable. */
export function parsePredictionReply(text: string): string | null {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end <= start) return null;
  try {
    const raw = JSON.parse(text.slice(start, end + 1)) as Record<string, unknown>;
    const out = typeof raw.text === "string" ? raw.text.trim().slice(0, 2000) : "";
    return out || null;
  } catch {
    return null;
  }
}

async function ask(system: string, user: string, apiKey: string, model: string, maxTokens: number): Promise<string> {
  const r = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({
      model,
      max_tokens: maxTokens,
      system: [{ type: "text", text: system, cache_control: { type: "ephemeral" } }],
      messages: [{ role: "user", content: user }],
    }),
    signal: AbortSignal.timeout(90_000),
  });
  if (!r.ok) throw new Error(`Anthropic answered ${r.status}`);
  const body = (await r.json()) as { content?: { type: string; text?: string }[] };
  return (body.content ?? [])
    .filter((c) => c.type === "text" && typeof c.text === "string")
    .map((c) => c.text as string)
    .join("");
}

export async function writeInsight(
  ctx: InsightContext,
  language: Language,
  apiKey: string,
  model = INSIGHT_MODEL,
): Promise<ParsedInsight> {
  const withCall = ctx.call !== null;
  const text = await ask(insightPrompt(language, withCall), insightMessage(ctx), apiKey, model, 3000);
  return parseInsightReply(text, language, withCall);
}

/**
 * The prediction for a draft that was prepared without one. The article it
 * reads is the one already on the page, so the reason it gives is drawn
 * from what a reader can check rather than from the raw data again.
 */
export async function writePrediction(
  body: InsightBody,
  language: Language,
  direction: Direction,
  notes: string | null,
  apiKey: string,
  model = INSIGHT_MODEL,
): Promise<string | null> {
  const article = [body.summary, ...body.sections.map((s) => `${s.heading}\n${s.text}`)].join("\n\n");
  const text = await ask(predictionPrompt(language, direction, notes), `ARTICLE:\n${article}`, apiKey, model, 600);
  return parsePredictionReply(text);
}
