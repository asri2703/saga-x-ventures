import { claimsIn } from "@/lib/claims";
import type { EducationBody, Topic } from "./topics";

/**
 * Turns Asri's rough points into a guide.
 *
 * The model is given a title, a topic and his notes, and writes prose from
 * them. It is never asked to supply the knowledge: a guide carries his name,
 * and a model filling gaps about risk or leverage would be inventing advice
 * for people deciding what to do with their money.
 *
 * That boundary is held in two places, because a prompt alone is a request
 * and not a promise: the prompt says to use the notes only, and
 * `parseGuideReply` refuses a draft that makes a performance claim. The
 * refusal matters more than it looks — this text is written straight into
 * Supabase, so the file guard in `claims.test.ts` never sees it.
 */

export const GUIDE_MODEL = "claude-sonnet-5-5";

export const GUIDE_PROMPT = `You turn a trader's rough notes into a teaching guide for people learning to trade gold (XAUUSD) and the major currency pairs. Several trading brands publish these under their own names, so never name a company, a brand or a person. Write clear, plain English that somebody new to trading can follow.

You are given a TITLE, a TOPIC and NOTES written by the trader whose guide this is.

Rules:
- The NOTES are the only source of fact. Do not invent numbers, definitions, rules, history or examples that are not in the notes. If the notes do not say it, do not write it.
- You may structure, order, explain and expand the wording of what the notes say. You may add a plain-language restatement of a term the notes use. You may not add a new claim.
- Where the notes are thin, write a shorter guide. A short honest guide beats a long invented one.
- No performance claims and never promise a result: no success-rate figures, no accuracy percentages, no promised or expected returns, no earnings figures.
- No trading instructions: no buy, sell, entry, stop loss or target, and no telling the reader what to do with their money.
- Teach, do not sell. No calls to action, no products, no urgency.
- Write for somebody who has never traded. Explain a term the first time it appears.
- Two to six sentences per section. One idea per sentence. Active voice.
- No em dashes, no emoji, no empty openers or closers, no hype words.
- Headings are your own, taken from what the notes actually cover. Between two and six sections.

For the picture, write image_prompt: one photorealistic 3D scene illustrating the subject with a clear focal point and a sense of depth. Describe real-looking materials and light. Use calm, symbolic objects (scales, brass weights, measuring tools, gold bars, coins without markings, a desk, a notebook). No identifiable people or faces, no logos, no flags with text, no letters or numbers in the image, no charts with readable values. image_alt describes the picture in one English sentence.

Reply with JSON only:
{"title": "the guide's title, under 90 characters", "dek": "one or two sentences saying what the reader will know by the end", "sections": [{"heading": "...", "text": "..."}], "image_prompt": "...", "image_alt": "..."}`;

export type GuideInput = {
  title: string;
  topic: Topic;
  /** Asri's rough points. The only source of fact the model is given. */
  notes: string;
};

export function guideMessage(input: GuideInput): string {
  return [
    `TITLE: ${input.title}`,
    `TOPIC: ${input.topic.name} — ${input.topic.blurb}`,
    "",
    "NOTES:",
    input.notes.trim(),
  ].join("\n");
}

export type ParsedGuide = {
  title: string;
  body: EducationBody;
  imagePrompt: string;
  imageAlt: string;
} | null;

/**
 * Reads the model's answer.
 *
 * Null unless it is a whole guide: a title, a summary, at least one section
 * with text under its heading, and a picture prompt. Null too when anything
 * in it makes a performance claim — a draft is cheap to lose and a claim
 * under Asri's name is not, so the whole draft goes rather than the sentence.
 */
export function parseGuideReply(text: string): ParsedGuide {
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
    .map((s) => ({ heading: str(s?.heading, 120), text: str(s?.text, 4000) }))
    .filter((s) => s.heading && s.text);
  if (sections.length === 0) return null;

  // Everything a reader would see, checked as one body of text.
  const everything = [title, dek, ...sections.flatMap((s) => [s.heading, s.text])].join("\n");
  if (claimsIn(everything).length > 0) return null;

  return { title, body: { dek, sections }, imagePrompt, imageAlt: imageAlt || title };
}

export async function writeGuide(input: GuideInput, apiKey: string, model = GUIDE_MODEL): Promise<ParsedGuide> {
  const r = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "content-type": "application/json", "x-api-key": apiKey, "anthropic-version": "2023-06-01" },
    body: JSON.stringify({
      model,
      max_tokens: 3000,
      system: [{ type: "text", text: GUIDE_PROMPT, cache_control: { type: "ephemeral" } }],
      messages: [{ role: "user", content: guideMessage(input) }],
    }),
    signal: AbortSignal.timeout(120_000),
  });
  if (!r.ok) throw new Error(`Anthropic answered ${r.status}`);
  const body = (await r.json()) as { content?: { type: string; text?: string }[] };
  const text = (body.content ?? [])
    .filter((c) => c.type === "text" && typeof c.text === "string")
    .map((c) => c.text as string)
    .join("");
  return parseGuideReply(text);
}
