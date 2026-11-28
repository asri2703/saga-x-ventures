import { describe, expect, it } from "vitest";
import { categoryFor, isArticleCategory, slugFor } from "../articles/types";
import { ARTICLE_HEADINGS, articleMessage, parseArticleReply } from "../articles/write";
import { HOUSE_STYLE, illustrationPrompt, pickGatewayToken } from "../articles/image";

describe("slugFor", () => {
  it("makes a plain, hyphenated slug with a short suffix", () => {
    expect(slugFor("Emas Melonjak Selepas Data NFP Lemah!", "AB12cd-99")).toBe("emas-melonjak-selepas-data-nfp-lemah-ab12cd");
  });
  it("drops accents and stays within length", () => {
    const slug = slugFor("Café ".repeat(30), "x1");
    expect(slug.startsWith("cafe-cafe")).toBe(true);
    expect(slug.length).toBeLessThanOrEqual(73);
    expect(slug).not.toMatch(/--/);
  });
  it("falls back when the title has no letters", () => {
    expect(slugFor("!!!", "abc")).toBe("artikel-abc");
  });
});

describe("categoryFor", () => {
  it("maps wire sections to members' categories", () => {
    expect(categoryFor("fed")).toBe("bank-pusat");
    expect(categoryFor("geopolitics")).toBe("geopolitik");
    expect(categoryFor("gold-demand")).toBe("emas");
    expect(categoryFor(null)).toBe("emas");
  });
  it("knows its own categories", () => {
    expect(isArticleCategory("matawang")).toBe(true);
    expect(isArticleCategory("crypto")).toBe(false);
  });
});

describe("articleMessage", () => {
  it("lists the story, every outlet, the moves and the week's releases", () => {
    const text = articleMessage({
      headline: "US forces disable ship trying to breach Iran blockade",
      publishedAt: "Sat 28 Nov, 07:55 MYT",
      impact: "high",
      brief: null,
      summary: "The US military disabled a merchant ship.",
      sources: ["Al Jazeera: US disables ship", "Reuters: US military says it disabled ship"],
      moves: "XAUUSD up, USDJPY down",
      upcoming: ["Jobs report (NFP), Fri 4 Dec, 21:30 MYT"],
    });
    expect(text).toContain("Tajuk asal: US forces disable ship");
    expect(text).toContain("- Reuters: US military says it disabled ship");
    expect(text).toContain("Pergerakan dijangka: XAUUSD up, USDJPY down");
    expect(text).toContain("- Jobs report (NFP), Fri 4 Dec, 21:30 MYT");
  });
});

describe("parseArticleReply", () => {
  const sections = ARTICLE_HEADINGS.map((heading) => ({ heading, text: `Teks untuk ${heading}.` }));
  const good = {
    title: "AS lumpuhkan kapal di Teluk Oman",
    dek: "Emas naik. Pasaran risau.",
    sections,
    image_prompt: "A stylised tanker on a navy sea",
    image_alt: "Ilustrasi kapal tangki di laut",
  };

  it("reads a whole article, even with words around it", () => {
    const parsed = parseArticleReply(`Berikut:\n${JSON.stringify(good)}`);
    expect(parsed?.title).toBe(good.title);
    expect(parsed?.body.sections).toHaveLength(4);
    expect(parsed?.imagePrompt).toBe(good.image_prompt);
  });
  it("refuses an article missing a section or the picture prompt", () => {
    expect(parseArticleReply(JSON.stringify({ ...good, sections: sections.slice(0, 3) }))).toBeNull();
    expect(parseArticleReply(JSON.stringify({ ...good, image_prompt: "" }))).toBeNull();
    expect(parseArticleReply("bukan json")).toBeNull();
  });
  it("uses the title as alt text when none is given", () => {
    expect(parseArticleReply(JSON.stringify({ ...good, image_alt: "" }))?.imageAlt).toBe(good.title);
  });
});

describe("illustrationPrompt", () => {
  it("always adds the house style that rules out people, logos and text", () => {
    const p = illustrationPrompt("  Gold bars beside a chart  ");
    expect(p.startsWith("Gold bars beside a chart")).toBe(true);
    expect(p).toContain(HOUSE_STYLE);
    expect(HOUSE_STYLE).toMatch(/no people/);
    expect(HOUSE_STYLE).toMatch(/no logos/);
  });
});

describe("pickGatewayToken", () => {
  it("prefers the gateway key, then the OIDC env var, then the request header", () => {
  expect(pickGatewayToken({ AI_GATEWAY_API_KEY: " key ", VERCEL_OIDC_TOKEN: "env" }, "hdr")).toBe("key");
  expect(pickGatewayToken({ VERCEL_OIDC_TOKEN: "env" }, "hdr")).toBe("env");
  expect(pickGatewayToken({ AI_GATEWAY_API_KEY: "  " }, " hdr ")).toBe("hdr");
  expect(pickGatewayToken({}, null)).toBeNull();
  });
});
