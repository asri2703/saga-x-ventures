import type { Brief } from "@/lib/terminal/brief";

/**
 * Malay versions of HQ's writing. Articles and insights are translated with
 * Sonnet as soon as a draft is written, and Asri can edit the Malay before
 * publishing. The wire's short briefs use Haiku, on first request from a
 * Malay brand. Numbers, dates, names and market terms stay exactly as they
 * are; headings come from a fixed list so every piece reads the same.
 */

export const TRANSLATE_MODEL = "claude-sonnet-5-5";
export const BRIEF_TRANSLATE_MODEL = "claude-haiku-5-5";

export type Translatable = {
  title: string;
  lead: string;
  sections: { heading: string; text: string }[];
  alt: string | null;
};

export const STYLE_RULES = `Write in natural Malaysian Malay (Bahasa Melayu) that a Malaysian trader reads easily, not stiff textbook Malay.
- Keep these exactly as they are, in English: instrument codes (XAUUSD, EURUSD, USDJPY, DXY ...), Fed, FOMC, NFP, CPI, PCE, PPI, GDP, COT, yield, safe-haven, names of people, outlets, institutions and places.
- Keep every number, percentage, date, time and price exactly as written.
- Gold is "emas"; the dollar is "dolar"; up is "naik", down is "turun", sideways is "mendatar".
- Do not add, drop or soften anything. Do not add advice. No em dashes, no emoji.
- Never write "bullish" or "bearish"; say "positif" or "negatif", or say plainly what supports or pressures the price.`;

export function translationPrompt(): string {
  return `You translate a market article from English to Malay.

${STYLE_RULES}
- Use the Malay heading given in HEADINGS for each English heading. Keep the sections in the same order.

Reply with JSON only:
{"title": "...", "lead": "...", "sections": [{"heading": "...", "text": "..."}], "alt": "... or null"}`;
}

export function translationMessage(input: Translatable, headings: Record<string, string>): string {
  return `HEADINGS:\n${JSON.stringify(headings)}\n\nARTICLE:\n${JSON.stringify(input)}`;
}

function jsonIn(text: string): Record<string, unknown> | null {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end <= start) return null;
  try {
    return JSON.parse(text.slice(start, end + 1)) as Record<string, unknown>;
  } catch {
    return null;
  }
}

const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

/** Reads the translation; null unless every section came back, in order. */
export function parseTranslation(text: string, source: Translatable, headings: Record<string, string>): Translatable | null {
  const raw = jsonIn(text);
  if (!raw || !Array.isArray(raw.sections)) return null;
  const title = str(raw.title, 160);
  const lead = str(raw.lead, 800);
  const sections = (raw.sections as Record<string, unknown>[]).map((s, i) => ({
    // The fixed heading wins over whatever the model wrote.
    heading: headings[source.sections[i]?.heading ?? ""] ?? str(s?.heading, 80),
    text: str(s?.text, 2500),
  }));
  if (!title || !lead || sections.length !== source.sections.length || sections.some((s) => !s.heading || !s.text)) return null;
  const alt = source.alt ? str(raw.alt, 300) || null : null;
  return { title, lead, sections, alt };
}

export async function askClaude(system: string, message: string, apiKey: string, model: string, maxTokens: number): Promise<string> {
  const r = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "content-type": "application/json", "x-api-key": apiKey, "anthropic-version": "2023-06-01" },
    body: JSON.stringify({
      model,
      max_tokens: maxTokens,
      system: [{ type: "text", text: system, cache_control: { type: "ephemeral" } }],
      messages: [{ role: "user", content: message }],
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

export async function translateToMalay(
  input: Translatable,
  headings: Record<string, string>,
  apiKey: string,
  model = TRANSLATE_MODEL,
): Promise<Translatable | null> {
  const text = await askClaude(translationPrompt(), translationMessage(input, headings), apiKey, model, 4000);
  return parseTranslation(text, input, headings);
}

/* ------------------------------- Wire briefs ------------------------------- */

const BRIEF_KEYS = ["title", "what_happened", "why_it_matters", "gold_impact", "what_to_watch"] as const;

export function briefPrompt(): string {
  return `You translate a short market news brief from English to Malay.

${STYLE_RULES}

Reply with JSON only, with the same keys: {"title": "...", "what_happened": "...", "why_it_matters": "...", "gold_impact": "...", "what_to_watch": "..."}`;
}

export function parseBriefTranslation(text: string): Brief | null {
  const raw = jsonIn(text);
  if (!raw) return null;
  const out = {} as Brief;
  for (const k of BRIEF_KEYS) {
    const v = str(raw[k], 1200);
    if (!v) return null;
    out[k] = v;
  }
  return out;
}

export async function translateBrief(brief: Brief, apiKey: string, model = BRIEF_TRANSLATE_MODEL): Promise<Brief | null> {
  const text = await askClaude(briefPrompt(), JSON.stringify(brief), apiKey, model, 1500);
  return parseBriefTranslation(text);
}
