import { describe, expect, it } from "vitest";
import { justReleased, newYorkInstant } from "../macro/calendar";
import { contextText, type InsightContext } from "../insights/context";
import { canPublish, TOPICS, topicByEvent } from "../insights/topics";
import { HEADINGS, insightPrompt, parseInsightReply, predictionPrompt } from "../insights/write";

/**
 * The auto-draft: when a release lands, HQ writes everything it can and
 * stops before the call, because the call is Asri's and the writer must
 * never invent one. These are the pure parts of that — which releases are
 * due, which topic covers them, and what the writer is asked for with and
 * without a direction in hand.
 */

const HOUR = 3_600_000;
// CPI, Thursday 10 December 2026, 08:30 New York.
const CPI = newYorkInstant("2026-12-10", 8, 30);

describe("justReleased", () => {
  it("names a release that landed within the window", () => {
    const kinds = justReleased(new Date(CPI.getTime() + HOUR), 20).map((e) => e.kind);
    expect(kinds).toContain("cpi");
  });

  it("does not name a release that has not happened yet", () => {
    // A minute before the embargo lifts there is no number to write about.
    const kinds = justReleased(new Date(CPI.getTime() - 60_000), 20).map((e) => e.kind);
    expect(kinds).not.toContain("cpi");
  });

  it("does not name a release older than the window", () => {
    // Yesterday's CPI already has its draft; the window is what stops the
    // sweep writing a second one every time it runs.
    const kinds = justReleased(new Date(CPI.getTime() + 21 * HOUR), 20).map((e) => e.kind);
    expect(kinds).not.toContain("cpi");
  });

  it("carries the release instant, which is what makes a draft unique", () => {
    const [event] = justReleased(new Date(CPI.getTime() + HOUR), 20).filter((e) => e.kind === "cpi");
    expect(event.at.toISOString()).toBe(CPI.toISOString());
  });
});

describe("topicByEvent", () => {
  it("reaches every topic that has a release from its event", () => {
    for (const topic of TOPICS) {
      if (topic.event) expect(topicByEvent(topic.event)?.slug).toBe(topic.slug);
    }
  });

  it("leaves the gold weekly view alone: it has no release to follow", () => {
    expect(TOPICS.find((t) => t.slug === "gold")?.event).toBeNull();
  });
});

const CTX: InsightContext = {
  topic: { slug: "cpi", name: "CPI inflation" },
  asOf: "2026-12-10T14:30:00Z",
  call: null,
  series: [],
  next: null,
  fed: null,
  news: [],
  lean: [],
  cot: [],
};

describe("a context with no call yet", () => {
  it("says the call is still to come rather than leaving it blank", () => {
    // A blank line here reads to the writer as "no view", which is a view.
    const text = contextText(CTX);
    expect(text).toContain("OUR CALL ON GOLD: (not given yet)");
  });
});

describe("insightPrompt", () => {
  it("asks for the prediction last when the call is in hand", () => {
    const prompt = insightPrompt("en", true);
    expect(prompt).toContain(HEADINGS.en[6]);
  });

  it("never asks for the prediction when there is no call", () => {
    // The whole point: the writer must not guess a direction. If the
    // section is in the brief, it will fill it.
    const prompt = insightPrompt("en", false);
    expect(prompt).not.toContain(HEADINGS.en[6]);
    expect(prompt).not.toContain("OUR CALL");
  });
});

describe("parseInsightReply", () => {
  const sections = HEADINGS.en.slice(0, 6).map((heading) => ({ heading, text: "A paragraph of it." }));
  const reply = (list: { heading: string; text: string }[]) =>
    JSON.stringify({ title: "CPI cools again", summary: "Two sentences. Really two.", sections: list });

  it("accepts a prepared article that stops before the prediction", () => {
    expect(parseInsightReply(reply(sections), "en", false)).not.toBeNull();
  });

  it("still refuses a called article that left the prediction out", () => {
    // With a call in hand, the box on the page has nothing to show.
    expect(parseInsightReply(reply(sections), "en", true)).toBeNull();
  });
});

describe("predictionPrompt", () => {
  it("states the direction it must explain and forbids changing it", () => {
    const prompt = predictionPrompt("en", "down", "Sell rallies 3680");
    expect(prompt).toContain("DOWN");
    expect(prompt).toContain("Sell rallies 3680");
    expect(prompt).toContain(HEADINGS.en[6]);
  });

  it("writes the Malay heading when the insight is Malay", () => {
    expect(predictionPrompt("ms", "up", null)).toContain(HEADINGS.ms[6]);
  });
});

describe("canPublish", () => {
  it("refuses an insight that is still waiting for the call", () => {
    // Brands read the prediction box. Publishing without one sends them a
    // page with a hole in it.
    expect(canPublish({ direction: null })).toBe(false);
  });

  it("allows one once the call is in", () => {
    expect(canPublish({ direction: "down" })).toBe(true);
  });
});
