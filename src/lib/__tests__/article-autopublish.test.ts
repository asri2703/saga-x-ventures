import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { checkArticle, looksMalay, pictureAllowed, plainDirection, plainDirectionPatch, titleSimilarity, wordCount } from "@/lib/articles/checks";
import { OFF, gate, heldToRetry, isSlot, killed, openRelease, targets, verdict, type AutopublishSettings } from "@/lib/articles/autopublish";
import { institutionFor, parseOfficial } from "@/lib/pictures/official";
import { plot } from "@/lib/pictures/chart";
import { parsePrices } from "@/lib/prices/gold";
import { AI_NOTE_AUTO } from "@/lib/brands/disclaimer";
import { namesUs } from "@/lib/white-label";
import type { Article, ArticleBody } from "@/lib/articles/types";

/**
 * Auto-publish lets the morning article go out with nobody reading it. The
 * checks are what stands in for the reader, and the switches are what keep
 * it from running before Asri says so.
 */

const sentence = "Gold held its ground as traders weighed softer US data against a firmer dollar this week.";
const para = (n: number) => Array.from({ length: n }, () => sentence).join(" ");

const body = (text = para(3)): ArticleBody => ({
  dek: "Gold steadied after the data. Traders now look to the Fed.",
  sections: [
    { heading: "What happened", text },
    { heading: "Why it matters", text },
    { heading: "What it means for gold and FX", text },
    { heading: "What to watch", text },
  ],
});

const good = (over: Partial<Article> = {}): Article =>
  ({
    id: "a1",
    title: "Gold steadies as softer US data meets a firmer dollar",
    body: body(),
    title_ms: "Emas stabil selepas data AS",
    body_ms: body(),
    image_alt: "Gold bars on a desk at blue hour",
    image_url: "https://example.com/a.jpg",
    ms_status: "ready",
    story_id: "s1",
    status: "draft",
    ...over,
  }) as Article;

describe("checkArticle", () => {
  it("passes a clean article", () => {
    expect(wordCount(good().body)).toBeGreaterThanOrEqual(150);
    expect(checkArticle(good(), { recent: [] })).toEqual([]);
  });

  it("holds an article with a direction word", () => {
    const reasons = checkArticle(good({ title: "Gold turns bullish as softer US data meets the dollar" }), { recent: [] });
    expect(reasons.join(" ")).toMatch(/bullish/);
  });

  it("holds an article that tells the reader what to trade", () => {
    const a = good({ body: body(`${para(3)} Place a stop loss under the low.`) });
    expect(checkArticle(a, { recent: [] }).join(" ")).toMatch(/what to trade/);
  });

  it("holds a performance claim or a promise", () => {
    const claim = good({ body: body(`${para(3)} This setup has a 90% win rate.`) }); // claims-guard: allow
    expect(checkArticle(claim, { recent: [] }).join(" ")).toMatch(/performance claim/);
    const hype = good({ body: body(`${para(3)} It is easy money.`) });
    expect(checkArticle(hype, { recent: [] }).join(" ")).toMatch(/hype/);
  });

  it("holds an article that names us", () => {
    const a = good({ body: body(`${para(3)} Mastery Signal members know this.`) });
    expect(checkArticle(a, { recent: [] }).join(" ")).toMatch(/names us/);
  });

  it("holds an article with no picture", () => {
    expect(checkArticle(good({ image_url: null }), { recent: [] }).join(" ")).toMatch(/picture/);
    expect(checkArticle({ ...good(), image_source: "ai" }, { recent: [] }).join(" ")).toMatch(/AI drawing/);
    const hotlinked = { ...good({ image_url: "https://images.unsplash.com/photo-1?w=1200" }), image_source: "unsplash" as const };
    expect(checkArticle(hotlinked, { recent: [] }).join(" ")).toMatch(/stock photo/);
    expect(checkArticle({ ...good(), image_source: "chart" }, { recent: [] })).toEqual([]);
  });

  it("lets out a real Unsplash photo inside HQ's own thumbnail, never the bare photo", () => {
    const stored = "https://kfjsdlqkebrepwjciedr.supabase.co/storage/v1/object/public/pictures/article/x.jpg";
    expect(checkArticle({ ...good({ image_url: stored }), image_source: "unsplash" }, { recent: [] })).toEqual([]);
    expect(pictureAllowed("unsplash", "https://images.unsplash.com/photo-1")).toBe(false);
    expect(pictureAllowed("pexels", "https://images.pexels.com/1.jpg")).toBe(false);
    expect(pictureAllowed("unsplash", stored)).toBe(true);
    expect(pictureAllowed("unsplash", null)).toBe(false);
    expect(pictureAllowed("unsplash", "not a url")).toBe(false);
    expect(pictureAllowed("ai", stored)).toBe(false);
    expect(pictureAllowed("wikimedia", "https://upload.wikimedia.org/a.jpg")).toBe(true);
    expect(pictureAllowed(null, null)).toBe(true);
  });

  it("publishes in English: a missing Malay copy never holds it back", () => {
    expect(checkArticle(good({ ms_status: "pending", title_ms: null, body_ms: null }), { recent: [] })).toEqual([]);
    expect(checkArticle(good({ ms_status: "failed" }), { recent: [] })).toEqual([]);
  });

  it("holds an article whose English text is really Malay", () => {
    const malay = "Harga emas naik selepas data pekerjaan Amerika yang lemah dan dolar turun kerana pelabur akan menunggu keputusan Fed untuk minggu ini.";
    const a = good({ body: body(Array.from({ length: 6 }, () => malay).join(" ")) });
    expect(checkArticle(a, { recent: [] }).join(" ")).toMatch(/not in English/);
    expect(looksMalay(sentence.repeat(5))).toBe(false);
  });

  it("holds one that is too short, missing a section, or has an em dash", () => {
    expect(checkArticle(good({ body: body("Short.") }), { recent: [] }).join(" ")).toMatch(/words/);
    const three = { ...body(), sections: body().sections.slice(0, 3) };
    expect(checkArticle(good({ body: three }), { recent: [] }).join(" ")).toMatch(/Sections missing/);
    expect(checkArticle(good({ title: "Gold steadies — softer US data meets the dollar" }), { recent: [] }).join(" ")).toMatch(/em dash/);
  });

  it("holds the same story told twice", () => {
    const sameStory = checkArticle(good(), { recent: [{ id: "b", title: "Something else entirely here", story_id: "s1" }] });
    expect(sameStory.join(" ")).toMatch(/already published/);
    const sameTitle = checkArticle(good(), {
      recent: [{ id: "b", title: "Gold steadies as softer US data meets firmer dollar", story_id: "s9" }],
    });
    expect(sameTitle.join(" ")).toMatch(/reads like one/);
  });

  it("does not count unrelated headlines as duplicates", () => {
    expect(titleSimilarity("Oil jumps on Gulf shipping fears", "Fed holds rates, signals patience")).toBeLessThan(0.2);
  });
});

const ON: AutopublishSettings = { enabled: true, dailyCap: 3, brandIds: [] };

describe("gate", () => {
  const base = { kill: undefined, settings: ON, publishedToday: 0, slotDone: false };

  it("is off by default, quietly", () => {
    expect(OFF.enabled).toBe(false);
    expect(gate({ ...base, settings: OFF })).toMatchObject({ go: false, quiet: true });
  });

  it("stops on the kill switch whatever the setting", () => {
    expect(gate({ ...base, kill: "1" }).go).toBe(false);
    expect(killed("true")).toBe(true);
    expect(killed("0")).toBe(false);
    expect(killed(undefined)).toBe(false);
  });

  it("runs each slot once a day and respects the cap", () => {
    expect(gate({ ...base, slotDone: true }).go).toBe(false);
    expect(gate({ ...base, publishedToday: 3 })).toMatchObject({ go: false, quiet: false });
    expect(gate(base).go).toBe(true);
  });

  it("holds a candidate that failed a check, else publishes", () => {
    expect(verdict(["It has no picture."])).toEqual({ outcome: "held", reasons: ["It has no picture."] });
    expect(verdict([])).toEqual({ outcome: "publish" });
  });

  it("knows its three slots", () => {
    expect(["morning", "evening", "data"].every(isSlot)).toBe(true);
    expect(isSlot("noon")).toBe(false);
    expect(isSlot(null)).toBe(false);
  });
});

describe("openRelease", () => {
  const at = new Date(Date.UTC(2026, 0, 9, 13, 30));
  const nfp = { kind: "jobs", at };
  it("opens 30 to 120 minutes after NFP, CPI or FOMC", () => {
    expect(openRelease([nfp], new Date(at.getTime() + 20 * 60_000))).toBeNull();
    expect(openRelease([nfp], new Date(at.getTime() + 45 * 60_000))).toBe(nfp);
    expect(openRelease([nfp], new Date(at.getTime() + 130 * 60_000))).toBeNull();
  });
  it("ignores smaller releases", () => {
    expect(openRelease([{ kind: "ppi", at }], new Date(at.getTime() + 45 * 60_000))).toBeNull();
  });
});

describe("pictures without AI", () => {
  it("sends Fed, White House and Treasury stories to official photos, the rest to the chart", () => {
    expect(institutionFor("Powell signals patience after FOMC")).toBe("fed");
    expect(institutionFor("Trump announces new tariffs on imports")).toBe("white-house");
    expect(institutionFor("Bessent says Treasury will act")).toBe("treasury");
    expect(institutionFor("Gold climbs as oil jumps on Gulf shipping fears")).toBeNull();
  });

  const page = (licence: string, artist: string, w = 1344, h = 768, categories = "") => ({
    query: {
      pages: {
        "1": {
          index: 1,
          imageinfo: [
            {
              thumburl: "https://upload.wikimedia.org/a.jpg",
              descriptionurl: "https://commons.wikimedia.org/wiki/File:A.jpg",
              thumbwidth: w,
              thumbheight: h,
              extmetadata: {
                LicenseShortName: { value: licence },
                Artist: { value: artist },
                Categories: { value: categories },
              },
            },
          ],
        },
      },
    },
  });

  it("takes only public-domain US government photos", () => {
    expect(parseOfficial(page("Public domain", "Federal Reserve"))).toHaveLength(1);
    expect(parseOfficial(page("Public domain", "Someone", 1344, 768, "PD US Government|Eccles Building"))).toHaveLength(1);
    expect(parseOfficial(page("CC BY-SA 4.0", "Federal Reserve"))).toHaveLength(0);
    expect(parseOfficial(page("Public domain", "A hobby photographer"))).toHaveLength(0);
    expect(parseOfficial(page("Public domain", "The White House", 700, 900))).toHaveLength(0);
  });

  it("places the news marker on the chart", () => {
    const bars = [0, 1, 2, 3].map((i) => ({ t: new Date(Date.UTC(2026, 0, 1, i)).toISOString(), c: 4000 + i }));
    const g = plot(bars, new Date(Date.UTC(2026, 0, 1, 1, 30)), 300, 100);
    expect(g?.marker).toBeCloseTo(150);
    expect(plot(bars, new Date(Date.UTC(2026, 0, 2)), 300, 100)?.marker).toBeNull();
  });

  it("reads the price reporter's post and refuses junk", () => {
    expect(parsePrices({ symbol: "XAUUSD.m", bars: [{ t: 1_766_000_000, c: 4321.5 }] })).toMatchObject({
      ok: true,
      report: { symbol: "XAUUSD" },
    });
    expect(parsePrices({ symbol: "XAUUSD", bars: [{ t: 5, c: 1 }] }).ok).toBe(false);
    expect(parsePrices({ symbol: "XAUUSD", bars: [] }).ok).toBe(false);
  });
});

describe("targets", () => {
  const brands = [{ id: "x" }, { id: "y" }];
  it("sends to every brand that may take articles when none are chosen", () => {
    expect(targets(brands, [])).toEqual(brands);
  });
  it("sends only to the chosen ones that may take articles", () => {
    expect(targets(brands, ["y", "z"])).toEqual([{ id: "y" }]);
  });
});

describe("the auto note", () => {
  it("does not claim a person reviewed it, and names nobody", () => {
    for (const text of Object.values(AI_NOTE_AUTO)) {
      expect(text).not.toMatch(/reviewed|disemak sebelum/i);
      expect(namesUs(text)).toBe(false);
    }
  });
});

describe("only the auto-publish job publishes on its own", () => {
  it("is scheduled at 8 AM and 8 PM Malaysia time, and every 15 minutes for data days", () => {
    const vercel = JSON.parse(fs.readFileSync(path.join(process.cwd(), "vercel.json"), "utf8")) as {
      crons: { path: string; schedule: string }[];
    };
    const at = (p: string) => vercel.crons.find((c) => c.path === p)?.schedule;
    expect(at("/api/articles/prepare")).toBe("50 22 * * *");
    expect(at("/api/articles/autopublish?slot=morning")).toBe("0 0 * * *");
    expect(at("/api/articles/autopublish?slot=evening")).toBe("0 12 * * *");
    expect(at("/api/articles/autopublish?slot=data")).toBe("*/15 * * * *");
  });

  it("reads the switch before it writes or publishes", () => {
    const source = fs.readFileSync(path.join(process.cwd(), "src/lib/articles/autopublish.ts"), "utf8");
    const run = source.slice(source.indexOf("export async function runAutopublish"));
    const off = run.indexOf("!settings.enabled");
    expect(off).toBeGreaterThan(-1);
    expect(off).toBeLessThan(run.indexOf("freshDraft("));
    expect(off).toBeLessThan(run.indexOf("setArticleStatus("));
  });

  it("never draws an automatic picture with AI", () => {
    const source = [
      fs.readFileSync(path.join(process.cwd(), "src/lib/articles/pipeline.ts"), "utf8"),
      fs.readFileSync(path.join(process.cwd(), "src/lib/pictures/auto.ts"), "utf8"),
    ].join("\n");
    expect(source).not.toMatch(/drawPicture|drawIllustration/);
  });
});

describe("direction words in plain English", () => {
  it("says bullish and bearish in plain words, keeping capitals", () => {
    expect(plainDirection("the effect on XAUUSD is moderately bullish")).toBe("the effect on XAUUSD is moderately supportive");
    expect(plainDirection("Bearish for the dollar")).toBe("Negative for the dollar");
    expect(plainDirection("kesan ialah bullish secara sederhana", "ms")).toBe("kesan ialah positif secara sederhana");
  });
  it("patches only the fields that change, so a held draft can go out", () => {
    const draft = { ...good(), body: body("Gold looks moderately bullish here.") };
    const patch = plainDirectionPatch(draft);
    expect(patch && Object.keys(patch)).toEqual(["body"]);
    expect(checkArticle({ ...draft, ...patch }, { recent: [] }).join(" ")).not.toMatch(/bullish/);
    expect(plainDirectionPatch(good())).toBeNull();
  });
  it("tells the writer and the translator not to use them", () => {
    const write = fs.readFileSync(path.join(process.cwd(), "src/lib/articles/write.ts"), "utf8");
    const translate = fs.readFileSync(path.join(process.cwd(), "src/lib/i18n/translate.ts"), "utf8");
    expect(write).toMatch(/Never write "bullish" or "bearish"/);
    expect(translate).toMatch(/Never write "bullish" or "bearish"/);
  });
});

describe("a held slot gets a second chance once its draft is fixed", () => {
  const held = { ran_at: "2026-12-19T00:00:39Z", slot: "morning", article_id: "a1", outcome: "held" as const };
  it("retries the slot when the draft changed after it was held", () => {
    expect(heldToRetry([held], [{ id: "a1", status: "draft", updated_at: "2026-12-19T02:55:00Z" }])).toEqual({ slot: "morning", articleId: "a1" });
  });
  it("leaves it when the draft is unchanged, already out, or the slot published", () => {
    expect(heldToRetry([held], [{ id: "a1", status: "draft", updated_at: "2026-12-18T23:00:00Z" }])).toBeNull();
    expect(heldToRetry([held], [{ id: "a1", status: "published", updated_at: "2026-12-19T02:55:00Z" }])).toBeNull();
    const out = { ...held, ran_at: "2026-12-19T03:00:00Z", outcome: "published" as const };
    expect(heldToRetry([held, out], [{ id: "a1", status: "draft", updated_at: "2026-12-19T02:55:00Z" }])).toBeNull();
  });
  it("does not loop: a second hold after the fix waits for another edit", () => {
    const again = { ...held, ran_at: "2026-12-19T03:15:00Z" };
    expect(heldToRetry([held, again], [{ id: "a1", status: "draft", updated_at: "2026-12-19T03:14:00Z" }])).toBeNull();
  });
});
