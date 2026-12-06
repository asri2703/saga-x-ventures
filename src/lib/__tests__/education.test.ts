import { expect, test } from "vitest";
import { presentEducation } from "@/lib/brands/present";
import { malayBody } from "@/lib/i18n/content";
import { TOPICS, byTopic, isTopic, slugify, topicBySlug } from "@/lib/education/topics";
import type { Guide } from "@/lib/education/topics";

/**
 * Education: the teaching section. What is tested here is the ordering,
 * because the order IS the product — a guide section whose pieces arrive
 * newest-first is a blog with a different heading.
 */

/** The fields byTopic actually orders by, plus an id to assert on. */
type Row = { id: string; topic: string; sort_order: number; created_at: string };

function guide(over: Partial<Row> = {}): Row {
  return { id: "1", topic: "basics", sort_order: 0, created_at: "2026-01-01T00:00:00Z", ...over };
}

test("the topics are unique, and ordered for a reader who knows nothing", () => {
  expect(TOPICS.length).toBeGreaterThan(1);
  expect(new Set(TOPICS.map((t) => t.slug)).size).toBe(TOPICS.length);
  // Whatever the list grows into, the first topic is where a beginner starts:
  // the page marks its first guide as the place to begin.
  expect(TOPICS[0].slug).toBe("basics");
});

test("every topic carries both languages, because the readers are Malaysian", () => {
  for (const topic of TOPICS) {
    expect(topic.name.length).toBeGreaterThan(0);
    expect(topic.name_ms.length).toBeGreaterThan(0);
  }
});

test("a topic is found by slug, and an unknown one is not guessed", () => {
  expect(topicBySlug("basics")?.slug).toBe("basics");
  expect(topicBySlug("nonsense")).toBeUndefined();
  expect(isTopic("basics")).toBe(true);
  expect(isTopic("nonsense")).toBe(false);
});

test("guides group into topics in TOPICS order, not in the order they arrived", () => {
  const last = TOPICS[TOPICS.length - 1].slug;
  const groups = byTopic([
    guide({ id: "late", topic: last }),
    guide({ id: "early", topic: "basics" }),
  ]);
  expect(groups.map((g) => g.topic.slug)).toEqual(["basics", last]);
  expect(groups[0].guides.map((g) => g.id)).toEqual(["early"]);
});

test("a topic with nothing published in it is left out, not shown empty", () => {
  const groups = byTopic([guide({ topic: "basics" })]);
  expect(groups).toHaveLength(1);
  expect(groups[0].topic.slug).toBe("basics");
});

test("within a topic, sort_order decides, and created_at only breaks a tie", () => {
  const groups = byTopic([
    guide({ id: "third", sort_order: 2 }),
    guide({ id: "tie-newer", sort_order: 1, created_at: "2026-05-01T00:00:00Z" }),
    guide({ id: "tie-older", sort_order: 1, created_at: "2026-01-01T00:00:00Z" }),
    guide({ id: "first", sort_order: 0 }),
  ]);
  // The older of a tie leads: two guides Asri gave the same position should
  // read in the order he wrote them, not in reverse.
  expect(groups[0].guides.map((g) => g.id)).toEqual(["first", "tie-older", "tie-newer", "third"]);
});

test("a guide filed under a topic that no longer exists is dropped, not shown loose", () => {
  // Removing a topic from TOPICS is a code change; a row may still name it.
  // Showing such a guide under no heading would put it outside the structure
  // that makes this a learning section.
  expect(byTopic([guide({ topic: "retired-topic" })])).toEqual([]);
});

test("a slug is made from the title, and survives punctuation", () => {
  expect(slugify("What is a lot size?")).toBe("what-is-a-lot-size");
  expect(slugify("  Risk: the 1% rule  ")).toBe("risk-the-1-rule");
  expect(slugify("Emas & USD")).toBe("emas-usd");
});

test("a slug fits the pattern the route validates, however long the title", () => {
  const slug = slugify("x".repeat(200));
  expect(slug).toMatch(/^[a-z0-9-]{1,90}$/);
});

test("a title with nothing usable in it yields no slug, rather than a bare dash", () => {
  expect(slugify("???")).toBe("");
  expect(slugify("")).toBe("");
});

/**
 * What a brand is handed. The white-label rule lives here: a brand pays so
 * that the piece reads as its own, so nothing in this payload may carry the
 * Saga X name.
 */

const full = (over: Partial<Guide> = {}): Guide =>
  ({
    id: "g1",
    slug: "what-is-a-lot",
    topic: "basics",
    sort_order: 0,
    title: "What is a lot?",
    body: { dek: "The unit every order is measured in.", sections: [{ heading: "Lots", text: "A standard lot is 100,000 units." }] },
    image_url: "https://example.com/a.png",
    image_prompt: null,
    image_alt: "A chart",
    image_model: null,
    image_source: "ai",
    image_credit: null,
    image_link: null,
    title_ms: null,
    body_ms: null,
    image_alt_ms: null,
    ms_status: null,
    ms_updated_at: null,
    status: "published",
    created_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-01-02T00:00:00Z",
    published_at: "2026-01-02T00:00:00Z",
    ...over,
  }) as Guide;

test("a guide reaches a brand with its topic named in the brand's language", () => {
  const en = presentEducation(full(), "en");
  expect(en.topic).toBe("basics");
  expect(en.topic_name).toBe(topicBySlug("basics")!.name);
  expect(presentEducation(full(), "ms").topic_name).toBe(topicBySlug("basics")!.name_ms);
});

test("the Malay copy is used only once it is ready", () => {
  const pending = full({ title_ms: "Apa itu lot?", body_ms: { dek: "Unit.", sections: [] }, ms_status: "pending" });
  // pending means a translation is still being worked on. Showing it would
  // publish half-finished writing under a brand's name.
  expect(presentEducation(pending, "ms").title).toBe("What is a lot?");
  expect(presentEducation(pending, "ms").language).toBe("en");

  const ready = full({ ...pending, ms_status: "ready" }) as Guide;
  expect(presentEducation(ready, "ms").title).toBe("Apa itu lot?");
  expect(presentEducation(ready, "ms").language).toBe("ms");
});

test("nothing handed to a brand carries the Saga X name", () => {
  // The client pays so the piece reads as its own. This is the one rule
  // that is cheapest to break by accident and most expensive to break.
  const payload = JSON.stringify(presentEducation(full(), "ms")).toLowerCase();
  expect(payload).not.toContain("saga");
  expect(payload).not.toContain("mastery");
  expect(payload).not.toContain("asri");
});

test("a guide carries no date for the reader to judge it by", () => {
  // Education stays true. published_at is there for a brand's own sync and
  // ordering, but there is no "written on" field inviting a brand to print
  // a date that would make correct teaching look stale.
  const payload = presentEducation(full(), "en");
  expect(payload).not.toHaveProperty("written_at");
  expect(payload.published_at).toBe("2026-01-02T00:00:00Z");
});

test("a guide with no picture says so, rather than offering a broken one", () => {
  expect(presentEducation(full({ image_url: null }), "en").image).toBeNull();
});

test("a guide's Malay body is keyed like an article's, so the summary survives", () => {
  // Insights keep their lead under `summary`; articles and guides keep it
  // under `dek`. presentEducation reads `body.dek`, so a guide translated
  // into the insight shape would publish with an empty summary and no error
  // anywhere — the failure this test exists to prevent.
  const sections = [{ heading: "Lots", text: "Satu lot standard ialah 100,000 unit." }];
  expect(malayBody("education", "Unit setiap order.", sections)).toEqual({
    dek: "Unit setiap order.",
    sections,
  });
  expect(malayBody("article", "Lead.", sections)).toEqual({ dek: "Lead.", sections });
  expect(malayBody("insight", "Lead.", sections)).toEqual({ summary: "Lead.", sections });
});
