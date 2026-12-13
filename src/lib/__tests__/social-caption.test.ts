import { describe, expect, it } from "vitest";
import { presentArticle, presentInsight } from "@/lib/brands/present";
import { OUR_NAMES, namesUs } from "@/lib/white-label";
import type { Article } from "@/lib/articles/types";
import type { Insight } from "@/lib/insights/topics";

const base = {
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
};

const article = {
  ...base,
  id: "a1",
  slug: "gold-held",
  category: "gold",
  title: "Gold held its range",
  body: { dek: "A quiet session.", sections: [{ heading: "What happened", text: "Numbers." }] },
  social_caption: "Gold went nowhere, and that is the story.",
} as unknown as Article;

const insight = {
  ...base,
  id: "i1",
  topic: "nfp",
  direction: "up",
  language: "en",
  title: "Gold into the jobs report",
  body: { summary: "A view.", sections: [{ heading: "What happened", text: "Numbers." }] },
  social_caption: null,
} as unknown as Insight;

describe("the caption a brand posts to social", () => {
  it("travels with an article, in both languages", () => {
    for (const lang of ["en", "ms"] as const) {
      expect(presentArticle(article, lang).social_caption).toBe("Gold went nowhere, and that is the story.");
    }
  });

  it("travels with an insight, and is null when none was written", () => {
    expect(presentInsight(insight, "en").social_caption).toBeNull();
  });
});

describe("a caption may name nobody", () => {
  it("catches us, whichever of our names is used", () => {
    expect(namesUs("Read it on Saga X")).toBe(true);
    expect(namesUs("from sagaxventures.com")).toBe(true);
    expect(namesUs("A Mastery Signal call")).toBe(true);
    expect(namesUs("Asri's view on gold")).toBe(true);
  });

  it("lets an ordinary caption through", () => {
    expect(namesUs("Gold went nowhere, and that is the story.")).toBe(false);
    expect(namesUs("")).toBe(false);
  });

  // The brand-layer test keeps its own copy of this pattern. If the two drift,
  // a caption could pass here and still break white label there.
  it("uses the same pattern the white-label test enforces", () => {
    const theirs = /saga\s*x|sagaxventures|mastery\s*signal|asri/i;
    expect(OUR_NAMES.source).toBe(theirs.source);
    expect(OUR_NAMES.flags).toBe(theirs.flags);
  });
});
