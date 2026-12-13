import { describe, expect, it } from "vitest";
import { sessionValue, validSession } from "../hq-admin";
import { cleanCode, codeHash, makeCode, normaliseEmail } from "../admin-login";
import { bearerKey, hashKey, makeApiKey } from "../brands/keys";
import { brandAccess, brandSlug, malaysiaDay } from "../brands/types";
import { parseBrandForm } from "../brands/form";
import { leanWord, presentArticle, presentInsight, presentStory } from "../brands/present";
import { summariseUsage, windowStart } from "../brands/usage";
import { RISK_DISCLAIMER } from "../brands/disclaimer";
import { parseBriefTranslation, parseTranslation } from "../i18n/translate";
import { ARTICLE_HEADINGS_MS, INSIGHT_HEADINGS_MS, headingMap } from "../i18n/headings";
import { ARTICLE_HEADINGS } from "../articles/write";
import { HEADINGS } from "../insights/write";
import type { Article } from "../articles/types";
import type { Insight } from "../insights/topics";
import type { FeedItem } from "../terminal/store";

const SECRET = "a-long-test-secret-0123456789";

describe("admin session", () => {
  it("accepts its own signed, unexpired value", () => {
    const now = Date.parse("2026-11-28T12:00:00Z");
    const v = sessionValue(SECRET, now + 60_000);
    expect(validSession(SECRET, v, now)).toBe(true);
  });
  it("refuses expired, tampered, foreign or empty values", () => {
    const now = Date.parse("2026-11-28T12:00:00Z");
    const v = sessionValue(SECRET, now + 60_000);
    expect(validSession(SECRET, v, now + 120_000)).toBe(false);
    const [, sig] = v.split(".");
    expect(validSession(SECRET, `${now + 999_999_999}.${sig}`, now)).toBe(false);
    expect(validSession("another-secret-0123456789", v, now)).toBe(false);
    expect(validSession(SECRET, undefined, now)).toBe(false);
    expect(validSession(SECRET, "garbage", now)).toBe(false);
  });
});

describe("login codes", () => {
  it("are six digits", () => {
    for (let i = 0; i < 50; i += 1) expect(makeCode()).toMatch(/^\d{6}$/);
  });
  it("clean what was typed and refuse the rest", () => {
    expect(cleanCode(" 123 456 ")).toBe("123456");
    expect(cleanCode("12345")).toBeNull();
    expect(cleanCode("12a456")).toBeNull();
  });
  it("hash per address, so a code for one address fails for another", () => {
    expect(codeHash(SECRET, "Asri@Example.com ", "123456")).toBe(codeHash(SECRET, "asri@example.com", "123456"));
    expect(codeHash(SECRET, "a@x.com", "123456")).not.toBe(codeHash(SECRET, "b@x.com", "123456"));
    expect(normaliseEmail("  A@B.COM ")).toBe("a@b.com");
  });
});

describe("API keys", () => {
  it("are long, prefixed, and stored only as a hash", () => {
    const { key, prefix, hash } = makeApiKey();
    expect(key.startsWith("sgx_")).toBe(true);
    expect(key.length).toBeGreaterThanOrEqual(46);
    expect(prefix).toBe(key.slice(0, 12));
    expect(hash).toBe(hashKey(key));
    expect(hash).not.toContain(key.slice(4, 20));
    expect(makeApiKey().key).not.toBe(key);
  });
  it("are read only from a Bearer header", () => {
    const { key } = makeApiKey();
    expect(bearerKey(`Bearer ${key}`)).toBe(key);
    expect(bearerKey(`bearer  ${key}`)).toBe(key);
    expect(bearerKey(key)).toBeNull();
    expect(bearerKey("Bearer sk-ant-something-else-entirely-0123456789")).toBeNull();
    expect(bearerKey(null)).toBeNull();
  });
});

describe("brand access", () => {
  const brand = { active: true, expires_on: "2026-12-31", features: ["articles", "insights"], languages: ["en", "ms"] };
  const now = new Date("2026-11-28T10:00:00Z");
  it("lets a brand read what its plan has", () => {
    expect(brandAccess(brand, "articles", "ms", now)).toBe("ok");
    expect(brandAccess(brand, null, "en", now)).toBe("ok");
  });
  it("stops at the switch, the end date, the plan and the language", () => {
    expect(brandAccess({ ...brand, active: false }, "articles", "en", now)).toBe("inactive");
    expect(brandAccess({ ...brand, expires_on: "2026-11-27" }, "articles", "en", now)).toBe("expired");
    expect(brandAccess(brand, "cot", "en", now)).toBe("feature");
    expect(brandAccess({ ...brand, languages: ["en"] }, "articles", "ms", now)).toBe("language");
  });
  it("counts the last day in Malaysia's calendar", () => {
    // 20:00 UTC on the 27th is already the 28th in Kuala Lumpur.
    expect(malaysiaDay(new Date("2026-11-27T20:00:00Z"))).toBe("2026-11-28");
    expect(brandAccess({ ...brand, expires_on: "2026-11-27" }, "articles", "en", new Date("2026-11-27T15:00:00Z"))).toBe("ok");
    expect(brandAccess({ ...brand, expires_on: "2026-11-27" }, "articles", "en", new Date("2026-11-27T17:00:00Z"))).toBe("expired");
  });
  it("makes plain slugs", () => {
    expect(brandSlug("  Gold Café Signals! ")).toBe("gold-cafe-signals");
    expect(brandSlug("!!!")).toBe("brand");
  });
});

function form(fields: Record<string, string | string[]>) {
  return {
    get: (n: string) => {
      const v = fields[n];
      return v === undefined ? null : Array.isArray(v) ? (v[0] ?? null) : v;
    },
    getAll: (n: string) => {
      const v = fields[n];
      return v === undefined ? [] : Array.isArray(v) ? v : [v];
    },
  };
}

describe("parseBrandForm", () => {
  it("reads a full form", () => {
    const r = parseBrandForm(
      form({ name: " Emas Pro ", languages: ["ms"], features: ["articles", "bogus"], active: "on", rate_per_minute: "120", expires_on: "2027-01-31" }),
    );
    expect(r.ok && r.input).toMatchObject({
      name: "Emas Pro",
      languages: ["ms"],
      features: ["articles"],
      active: true,
      rate_per_minute: 120,
      expires_on: "2027-01-31",
      contact_email: null,
    });
  });
  it("needs a name, a language and a feed, and a sane rate", () => {
    expect(parseBrandForm(form({ languages: ["en"], features: ["articles"] })).ok).toBe(false);
    expect(parseBrandForm(form({ name: "X", features: ["articles"] })).ok).toBe(false);
    expect(parseBrandForm(form({ name: "X", languages: ["en"] })).ok).toBe(false);
    expect(parseBrandForm(form({ name: "X", languages: ["en"], features: ["cot"], rate_per_minute: "0" })).ok).toBe(false);
    expect(parseBrandForm(form({ name: "X", languages: ["en"], features: ["cot"], expires_on: "soon" })).ok).toBe(false);
  });
  it("treats an unticked switch as off", () => {
    const r = parseBrandForm(form({ name: "X", languages: ["en"], features: ["cot"] }));
    expect(r.ok && r.input.active).toBe(false);
  });
});

const ARTICLE: Article = {
  id: "a1",
  slug: "tariffs-last-abc123",
  category: "trade",
  title: "Tariffs look set to last",
  body: { dek: "Tariffs stay. Gold watches.", sections: ARTICLE_HEADINGS.map((h) => ({ heading: h, text: `EN ${h}` })) },
  image_url: "https://images.unsplash.com/x",
  image_prompt: null,
  image_alt: "A port",
  story_id: null,
  model: null,
  image_model: null,
  image_source: "unsplash",
  image_credit: "Jane Doe",
  image_link: "https://unsplash.com/@jane",
  title_ms: "Tarif dijangka kekal",
  body_ms: { dek: "Tarif kekal. Emas memerhati.", sections: ARTICLE_HEADINGS.map((h) => ({ heading: ARTICLE_HEADINGS_MS[h], text: `MS ${h}` })) },
  image_alt_ms: "Sebuah pelabuhan",
  ms_status: "ready",
  ms_updated_at: null,
  status: "published",
  created_at: "2026-11-28T00:00:00Z",
  updated_at: "2026-11-28T00:00:00Z",
  social_caption: null,
  published_at: "2026-11-28T01:00:00Z",
};

describe("presentArticle", () => {
  it("gives each language its own copy and labels", () => {
    const en = presentArticle(ARTICLE, "en");
    const ms = presentArticle(ARTICLE, "ms");
    expect(en).toMatchObject({ title: "Tariffs look set to last", category_label: "Trade and Tariffs", language: "en" });
    expect(ms).toMatchObject({ title: "Tarif dijangka kekal", category_label: "Perdagangan dan tarif", language: "ms" });
    expect(ms.sections[0].heading).toBe("Apa yang berlaku");
    expect(en.image?.credit).toBe("Photo: Jane Doe / Unsplash");
    expect(ms.image).toMatchObject({ credit: "Foto: Jane Doe / Unsplash", alt: "Sebuah pelabuhan" });
  });
  it("labels AI pictures in Malay too", () => {
    const ai = { ...ARTICLE, image_source: "ai" as const, image_credit: null };
    expect(presentArticle(ai, "ms").image?.credit).toBe("Ilustrasi AI");
  });
  it("never carries internal fields", () => {
    const json = JSON.stringify(presentArticle(ARTICLE, "en"));
    expect(json).not.toMatch(/image_prompt|story_id|"model"|Mastery|Asri/);
  });
});

const INSIGHT: Insight = {
  id: "i1",
  topic: "cpi",
  direction: "up",
  prepared_for: null,
  language: "en",
  notes: "buy dips",
  title: "Hot CPI keeps gold bid",
  body: {
    summary: "Gold up. Inflation is rising.",
    sections: [
      { heading: "What the data says", text: "CPI rose." },
      { heading: "Market prediction", text: "Gold up, on hotter inflation." },
    ],
  },
  model: null,
  image_url: null,
  image_prompt: null,
  image_alt: null,
  image_source: null,
  image_credit: null,
  image_link: null,
  title_ms: "CPI panas, emas kukuh",
  body_ms: {
    summary: "Emas naik. Inflasi meningkat.",
    sections: [
      { heading: "Apa kata data", text: "CPI naik." },
      { heading: "Ramalan pasaran", text: "Emas naik, kerana inflasi lebih panas." },
    ],
  },
  image_alt_ms: null,
  ms_status: "stale",
  ms_updated_at: null,
  status: "published",
  created_at: "2026-11-28T00:00:00Z",
  updated_at: "2026-11-28T00:00:00Z",
  social_caption: null,
  published_at: "2026-11-28T01:00:00Z",
};

describe("presentInsight", () => {
  it("lifts the market prediction out of the sections", () => {
    const en = presentInsight(INSIGHT, "en");
    expect(en.prediction).toEqual({ direction: "up", label: "Gold up", text: "Gold up, on hotter inflation." });
    expect(en.sections.map((s) => s.heading)).toEqual(["What the data says"]);
    const ms = presentInsight(INSIGHT, "ms");
    expect(ms.prediction).toEqual({ direction: "up", label: "Emas naik", text: "Emas naik, kerana inflasi lebih panas." });
    expect(ms.topic_name).toBe("Inflasi CPI");
  });
  it("keeps notes and names out", () => {
    expect(JSON.stringify(presentInsight(INSIGHT, "en"))).not.toMatch(/buy dips|notes|Asri|Mastery/);
  });
});

describe("presentStory", () => {
  const story = {
    id: "s1",
    headline: "Outlet's own headline, theirs to keep",
    url: "https://example.com/a",
    outlet: "Al Jazeera",
    social_caption: null,
  published_at: "2026-11-28T00:00:00Z",
    impact: "high",
    direction: "bullish",
    summary: "x",
    category: "trade",
    image_url: null,
    image_credit: null,
    image_link: null,
    image_source: null,
    assets: [{ symbol: "XAUUSD", direction: "up" }],
    brief: { title: "Our title", what_happened: "a", why_it_matters: "b", gold_impact: "c", what_to_watch: "d" },
    last_update_at: "2026-11-28T00:00:00Z",
    source_count: 2,
    official: false,
    sources: [
      { outlet: "Al Jazeera", url: "https://example.com/a", headline: "Outlet's own headline, theirs to keep", published_at: "x" },
      { outlet: "BBC", url: "https://example.com/b", headline: "Another outlet's headline", published_at: "x" },
    ],
  } as FeedItem;

  it("passes on our brief and links, never an outlet's words", () => {
    const out = presentStory(story, "en");
    expect(out?.title).toBe("Our title");
    expect(out?.sources).toEqual([
      { outlet: "Al Jazeera", url: "https://example.com/a" },
      { outlet: "BBC", url: "https://example.com/b" },
    ]);
    expect(JSON.stringify(out)).not.toMatch(/headline|bullish/);
  });
  it("uses the Malay brief when there is one, and says which it used", () => {
    const ms = { title: "Tajuk kami", what_happened: "a", why_it_matters: "b", gold_impact: "c", what_to_watch: "d" };
    expect(presentStory({ ...story, brief_ms: ms }, "ms")).toMatchObject({ title: "Tajuk kami", language: "ms" });
    expect(presentStory(story, "ms")).toMatchObject({ title: "Our title", language: "en" });
  });
  it("leaves out stories with nothing of ours", () => {
    expect(presentStory({ ...story, brief: null }, "en")).toBeNull();
  });
  it("words the COT lean without bullish or bearish", () => {
    expect(leanWord("Bullish", "en")).toBe("up");
    expect(leanWord("Bearish", "ms")).toBe("turun");
  });
});

describe("usage", () => {
  it("totals by endpoint, day and brand", () => {
    const s = summariseUsage([
      { brand_id: "b1", day: "2026-11-27", endpoint: "en/articles", calls: 5 },
      { brand_id: "b1", day: "2026-11-28", endpoint: "en/articles", calls: 3 },
      { brand_id: "b2", day: "2026-11-28", endpoint: "ms/insights", calls: 10 },
    ]);
    expect(s.total).toBe(18);
    expect(s.byEndpoint[0]).toEqual({ endpoint: "ms/insights", calls: 10 });
    expect(s.byDay[0]).toEqual({ day: "2026-11-28", calls: 13 });
    expect(s.byBrand).toEqual([
      { brandId: "b2", calls: 10 },
      { brandId: "b1", calls: 8 },
    ]);
  });
});

describe("Malay translation", () => {
  const source = {
    title: "Gold rises",
    lead: "Gold rose 1.2% on Friday.",
    sections: [
      { heading: "What happened", text: "Gold rose." },
      { heading: "What to watch", text: "NFP on Friday." },
    ],
    alt: "Gold bars",
  };
  const map = headingMap(source.sections, ARTICLE_HEADINGS_MS);

  it("keeps the fixed headings, whatever the model wrote", () => {
    const reply = JSON.stringify({
      title: "Emas naik",
      lead: "Emas naik 1.2% pada hari Jumaat.",
      sections: [
        { heading: "Apa berlaku?", text: "Emas naik." },
        { heading: "Perhatikan", text: "NFP pada Jumaat." },
      ],
      alt: "Jongkong emas",
    });
    const out = parseTranslation(`Here:\n${reply}`, source, map);
    expect(out?.sections.map((s) => s.heading)).toEqual(["Apa yang berlaku", "Apa perlu diperhati"]);
    expect(out?.alt).toBe("Jongkong emas");
  });
  it("refuses a translation that dropped a section or the title", () => {
    expect(parseTranslation(JSON.stringify({ title: "x", lead: "y", sections: [{ heading: "a", text: "b" }] }), source, map)).toBeNull();
    expect(parseTranslation(JSON.stringify({ title: "", lead: "y", sections: source.sections }), source, map)).toBeNull();
    expect(parseTranslation("not json", source, map)).toBeNull();
  });
  it("has a Malay heading for every English one", () => {
    for (const h of ARTICLE_HEADINGS) expect(ARTICLE_HEADINGS_MS[h]).toBeTruthy();
    for (const h of HEADINGS.en) expect(INSIGHT_HEADINGS_MS[h]).toBeTruthy();
    expect(INSIGHT_HEADINGS_MS["Market prediction"]).toBe("Ramalan pasaran");
    expect(INSIGHT_HEADINGS_MS["Our call"]).toBe("Ramalan pasaran");
  });
  it("reads a translated brief only when every field is there", () => {
    const full = { title: "a", what_happened: "b", why_it_matters: "c", gold_impact: "d", what_to_watch: "e" };
    expect(parseBriefTranslation(JSON.stringify(full))).toEqual(full);
    expect(parseBriefTranslation(JSON.stringify({ ...full, gold_impact: "" }))).toBeNull();
  });
});

describe("risk disclaimer", () => {
  it("says it is not advice and warns of loss, in both languages", () => {
    expect(RISK_DISCLAIMER.en).toMatch(/not financial advice/);
    expect(RISK_DISCLAIMER.en).toMatch(/lose/);
    expect(RISK_DISCLAIMER.ms).toMatch(/bukan nasihat kewangan/);
    expect(RISK_DISCLAIMER.ms).toMatch(/rugi/);
  });
});

describe("windowStart", () => {
  it("counts days back from today in Malaysia", () => {
    expect(windowStart(1, new Date("2026-11-27T20:00:00Z"))).toBe("2026-11-28");
    expect(windowStart(14, new Date("2026-11-28T04:00:00Z"))).toBe("2026-11-15");
  });
});

describe("an insight with no call yet", () => {
  it("gives a brand no prediction rather than a guessed one", () => {
  // A prepared draft is not published, so this should not arise — but the
  // payload says null rather than guessing a direction, because a label
  // reading "sideways" would be a call we did not make.
    const waiting = presentInsight({ ...INSIGHT, direction: null }, "en");
    expect(waiting.prediction).toBeNull();
  });
});
