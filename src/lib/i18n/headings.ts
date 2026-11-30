import { ARTICLE_HEADINGS } from "@/lib/articles/write";
import { HEADINGS } from "@/lib/insights/write";

/** The Malay heading for each English one, so every piece reads the same. */
export const ARTICLE_HEADINGS_MS: Record<(typeof ARTICLE_HEADINGS)[number], string> = {
  "What happened": "Apa yang berlaku",
  "Why it matters": "Kenapa ia penting",
  "What it means for gold and FX": "Kesan kepada emas dan FX",
  "What to watch": "Apa perlu diperhati",
};

export const INSIGHT_HEADINGS_MS: Record<string, string> = Object.fromEntries(
  HEADINGS.en.map((h, i) => [h, HEADINGS.ms[i]]),
);
// Drafts written before "Market prediction" replaced "Our call".
INSIGHT_HEADINGS_MS["Our call"] = "Ramalan pasaran";
INSIGHT_HEADINGS_MS["Risks to the call"] = "Risiko pandangan ini";

/** The Malay heading for an English one; an unknown heading is left for the translator. */
export function headingMap(sections: { heading: string }[], known: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const s of sections) if (known[s.heading]) out[s.heading] = known[s.heading];
  return out;
}
