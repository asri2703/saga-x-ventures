import { describe, expect, it } from "vitest";
import { candles, fitSize } from "@/lib/pictures/thumbnail";
import { CATEGORY_QUERIES, parseThumbReply, photoQueries, thumbTextFrom } from "@/lib/pictures/thumb-content";

const bars = (n: number) => Array.from({ length: n }, (_, i) => ({ t: new Date(2026, 11, 19, 0, i * 15).toISOString(), c: 2600 + Math.sin(i) * 5 }));

describe("article thumbnail", () => {
  it("keeps a long line on one row by shrinking it, within limits", () => {
    expect(fitSize("SANCTIONS", 150, 70, 1100, 0.68)).toBe(150);
    expect(fitSize("A VERY LONG KEYWORD HERE", 150, 70, 1100, 0.68)).toBeLessThan(150);
    expect(fitSize("X".repeat(200), 150, 70, 1100, 0.68)).toBe(70);
  });

  it("draws candles only with enough prices", () => {
    expect(candles(bars(5), 400, 100)).toEqual([]);
    const c = candles(bars(60), 400, 100, 40);
    expect(c).toHaveLength(40);
    for (const k of c) {
      expect(k.top).toBeLessThanOrEqual(k.bottom);
      expect(k.top).toBeGreaterThanOrEqual(0);
      expect(k.bottom).toBeLessThanOrEqual(100);
    }
  });

  it("looks for a photo of the story's subject first, then its section", () => {
    const hormuz = photoQueries("Tankers attacked near the Strait of Hormuz", "geopolitics");
    expect(hormuz[0]).toMatch(/tanker/);
    expect(hormuz.slice(-2)).toEqual(CATEGORY_QUERIES.geopolitics);
    expect(photoQueries("Iran oil sanctions widen", "energy")[0]).toMatch(/oil tanker/);
    expect(photoQueries("Bank of Japan hikes rates", "central-banks")[0]).toMatch(/Tokyo/);
    expect(photoQueries("Jobs data beat forecasts", "economy")).toEqual(CATEGORY_QUERIES.economy);
  });

  it("reads the model's words and refuses ones that break the house rules", () => {
    const ok = '{"line1":"US Tightens Iran Oil","keyword":"sanctions","gold":"up","gold_words":"Gold may firm"}';
    expect(parseThumbReply(`Here: ${ok}`)).toEqual({ line1: "US Tightens Iran Oil", keyword: "SANCTIONS", gold: "up", goldWords: "Gold may firm" });
    expect(parseThumbReply(ok.replace("Gold may firm", "Bullish gold"))).toBeNull();
    expect(parseThumbReply(ok.replace('"up"', '"sideways"'))).toBeNull();
    expect(parseThumbReply(ok.replace("US Tightens Iran Oil", "x".repeat(40)))).toBeNull();
    expect(parseThumbReply("no json")).toBeNull();
  });

  it("makes plain words when the model is not there", () => {
    const t = thumbTextFrom("US widens Iran oil and petrochemical sanctions; gold may firm", "energy", "up");
    expect(t.keyword).toBe("OIL");
    expect(t.goldWords).toBe("Gold may firm");
    expect([...t.line1].length).toBeLessThanOrEqual(28);
    expect(t.line1).not.toMatch(/;/);
    expect(thumbTextFrom("Dollar slips", "currencies", "down").goldWords).toBe("Gold may ease");
  });
});
