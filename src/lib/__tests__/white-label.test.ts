import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { AI_NOTE, RISK_DISCLAIMER } from "@/lib/brands/disclaimer";
import { presentArticle, presentInsight } from "@/lib/brands/present";
import { contextText, type InsightContext } from "@/lib/insights/context";
import { insightPrompt } from "@/lib/insights/write";
import { ARTICLE_PROMPT } from "@/lib/articles/write";
import type { Article } from "@/lib/articles/types";
import type { Insight } from "@/lib/insights/topics";

/**
 * A client pays for this coverage so that it reads as the client's own. The
 * moment our name, our byline or a link back to us travels with a piece, the
 * thing they bought is gone — and it would travel quietly, in a disclaimer or
 * a credit line nobody re-reads.
 *
 * So it is a test. Anything the API hands a brand is scanned for us.
 */

const OURS = /saga\s*x|sagaxventures|mastery\s*signal|asri/i;

const body = { summary: "Gold held its range.", dek: "Gold held its range.", sections: [{ heading: "What happened", text: "Prices moved." }] };

const article = {
  id: "a1",
  slug: "gold-held",
  category: "gold",
  title: "Gold held its range",
  body,
  body_ms: null,
  title_ms: null,
  ms_status: "none",
  image_url: null,
  image_alt: null,
  image_alt_ms: null,
  image_source: null,
  image_credit: null,
  image_link: null,
  status: "published",
  published_at: "2026-12-01T00:00:00Z",
  updated_at: "2026-12-01T00:00:00Z",
} as unknown as Article;

const insight = {
  id: "i1",
  topic: "nfp",
  direction: "up",
  language: "en",
  title: "Gold into the jobs report",
  body: { summary: "A view.", sections: [{ heading: "What happened", text: "Numbers." }, { heading: "Market prediction", text: "Higher." }] },
  body_ms: null,
  title_ms: null,
  ms_status: "none",
  image_url: null,
  image_alt: null,
  image_alt_ms: null,
  image_source: null,
  image_credit: null,
  image_link: null,
  status: "published",
  published_at: "2026-12-01T00:00:00Z",
  updated_at: "2026-12-01T00:00:00Z",
} as unknown as Insight;

const CONTEXT: InsightContext = {
  topic: { slug: "nfp", name: "Jobs report (NFP)" },
  asOf: "2026-11-28T11:00:00Z",
  call: { direction: "up", notes: "Buy dips 3620" },
  series: [
    {
      def: { slug: "nfp", name: "Nonfarm payrolls", unit: "Change in jobs, thousands", suffix: "K", decimals: 0, frequency: "Monthly", source: "BLS" },
      recent: [{ date: "2026-10-01", value: 64 }],
      estimate: { period: "2026-11-01", value: 88, method: "Average of the last three months" },
      gap: null,
    },
  ],
  next: { name: "Jobs report (NFP)", at: "2026-12-04T13:30:00Z" },
  fed: null,
  news: [],
  lean: [],
  cot: [],
};

describe("what the writer is told", () => {
  /**
   * The leak that got through: the prompt told the writer to call our own
   * figure a "Saga estimate", and it did, inside an insight a brand had
   * published. The guard below watched what we hand a brand; it never watched
   * what we hand the writer, and the writer is where the words come from.
   */
  it("never puts our name in the insight prompt", () => {
    for (const lang of ["en", "ms"] as const) {
      for (const withCall of [true, false]) {
        expect(insightPrompt(lang, withCall)).not.toMatch(OURS);
      }
    }
  });

  it("never puts our name in the article prompt", () => {
    expect(ARTICLE_PROMPT).not.toMatch(OURS);
  });

  it("never puts our name in the data an insight is written from", () => {
    expect(contextText(CONTEXT)).not.toMatch(OURS);
  });

  it("still calls our own figure ours, so it is never mistaken for consensus", () => {
    expect(contextText(CONTEXT)).toContain("Our own estimate");
  });
});

describe("the detector", () => {
  it("would catch us if we were there", () => {
    expect("Written by the Saga X desk").toMatch(OURS);
    expect("Source: sagaxventures.com").toMatch(OURS);
    expect("Gold held its range").not.toMatch(OURS);
  });
});

describe("what a brand is handed", () => {
  it("names nobody in an article, in either language", () => {
    for (const lang of ["en", "ms"] as const) {
      expect(JSON.stringify(presentArticle(article, lang))).not.toMatch(OURS);
    }
  });

  it("names nobody in an insight, in either language", () => {
    for (const lang of ["en", "ms"] as const) {
      expect(JSON.stringify(presentInsight(insight, lang))).not.toMatch(OURS);
    }
  });

  it("keeps the risk warning and the AI note brand-neutral", () => {
    for (const text of [...Object.values(RISK_DISCLAIMER), ...Object.values(AI_NOTE)]) {
      expect(text).not.toMatch(OURS);
    }
  });

  it("sends no link back to us anywhere in the brand layer", () => {
    const dir = path.join(process.cwd(), "src/lib/brands");
    const text = fs
      .readdirSync(dir)
      .filter((f) => f.endsWith(".ts"))
      .map((f) => fs.readFileSync(path.join(dir, f), "utf8"))
      // Comments explain the rule and may name us; the shipped strings may not.
      .join("\n")
      .replace(/\/\*[\s\S]*?\*\//g, "")
      .replace(/\/\/.*$/gm, "");
    expect(text).not.toMatch(/sagaxventures|saga-x/i);
  });
});
