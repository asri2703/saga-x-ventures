import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { pickStory } from "@/lib/articles/morning";
import type { FeedItem } from "@/lib/terminal/store";

/**
 * The morning job writes one article from the wire. Which story it picks is
 * the whole judgement: it must be the strongest thing that happened, and it
 * must never be one Asri has already had written.
 */

const story = (id: string, impact: "high" | "medium" | "low", minutesAgo: number): FeedItem =>
  ({
    id,
    impact,
    last_update_at: new Date(Date.UTC(2026, 11, 1, 0, 0) - minutesAgo * 60_000).toISOString(),
    headline: `Story ${id}`,
  }) as unknown as FeedItem;

describe("pickStory", () => {
  it("takes the strongest story, not the newest", () => {
    const picked = pickStory([story("new", "medium", 5), story("big", "high", 300)], new Set());
    expect(picked?.id).toBe("big");
  });

  it("breaks a tie on impact with the fresher story", () => {
    const picked = pickStory([story("old", "high", 600), story("fresh", "high", 30)], new Set());
    expect(picked?.id).toBe("fresh");
  });

  it("skips stories that already have an article", () => {
    const picked = pickStory([story("done", "high", 10), story("free", "medium", 400)], new Set(["done"]));
    expect(picked?.id).toBe("free");
  });

  it("writes nothing rather than something weak when every story is taken", () => {
    expect(pickStory([story("done", "high", 10)], new Set(["done"]))).toBeNull();
  });

  it("writes nothing when the wire is empty", () => {
    expect(pickStory([], new Set())).toBeNull();
  });
});

/**
 * The one rule the job must never break: it writes, it does not publish.
 * A scan, because the mistake would be a single added line in a file whose
 * tests all still pass.
 */
describe("the morning job never publishes", () => {
  it("neither sets a status nor reaches the publish action", () => {
    const source = [
      fs.readFileSync(path.join(process.cwd(), "src/lib/articles/morning.ts"), "utf8"),
      fs.readFileSync(path.join(process.cwd(), "src/app/api/articles/prepare/route.ts"), "utf8"),
    ].join("\n");
    expect(source).not.toMatch(/setArticleStatus|["']published["']/);
  });
});
