import { describe, expect, it } from "vitest";
import { changedSince, eligible, isKind, split } from "@/lib/brands/publications";
import type { Brand } from "@/lib/brands/types";

/**
 * Who a piece may go to, and what a tick-box means.
 *
 * Publishing used to mean every brand saw everything. Now Asri chooses, so
 * two things have to be exact: the list he is offered must leave out brands
 * that cannot be sent to at all, and an unticked box must mean withdrawn
 * rather than ignored — a brand left showing a piece Asri pulled is the one
 * failure this feature exists to prevent.
 */

const brand = (over: Partial<Brand> = {}): Brand =>
  ({
    id: "b1",
    name: "Mastery",
    slug: "mastery",
    languages: ["en"],
    features: ["articles", "insights"],
    active: true,
    expires_on: null,
    rate_per_minute: 60,
    ...over,
  }) as Brand;

const now = new Date("2026-12-01T00:00:00Z");

describe("eligible", () => {
  it("offers a brand that is on and licensed for the feed", () => {
    expect(eligible([brand()], "articles", now).map((b) => b.id)).toEqual(["b1"]);
  });

  it("leaves out a brand that is switched off", () => {
    expect(eligible([brand({ active: false })], "articles", now)).toEqual([]);
  });

  it("leaves out a brand whose licence ran out", () => {
    expect(eligible([brand({ expires_on: "2026-11-30" })], "articles", now)).toEqual([]);
  });

  it("keeps a brand whose licence runs out today", () => {
    expect(eligible([brand({ expires_on: "2026-12-01" })], "articles", now)).toHaveLength(1);
  });

  it("leaves out a brand that does not take this feed", () => {
    expect(eligible([brand({ features: ["articles"] })], "insights", now)).toEqual([]);
  });
});

describe("split", () => {
  it("sends to what was ticked and withdraws what was not", () => {
    const { send, withdraw } = split(["a", "b", "c"], ["a", "c"]);
    expect(send).toEqual(["a", "c"]);
    expect(withdraw).toEqual(["b"]);
  });

  it("withdraws from every brand when nothing is ticked", () => {
    expect(split(["a", "b"], []).withdraw).toEqual(["a", "b"]);
  });

  it("ignores a tick for a brand that was never offered", () => {
    // A form can be posted by hand. A brand that is off must not be sent to
    // because somebody sent its id.
    const { send } = split(["a"], ["a", "gatecrasher"]);
    expect(send).toEqual(["a"]);
  });
});

/**
 * What a brand syncing from a cursor still needs. Found by running the real
 * thing: an old piece sent to a brand today has not been edited since, and a
 * cursor that watched only `updated_at` let it fall through — the brand would
 * never have received it at all.
 */
describe("changedSince", () => {
  const since = new Date("2026-12-01T00:00:00Z");
  const row = (id: string, updated: string) => ({ id, updated_at: updated });
  const live = (id: string, sent: string) => ({ id, sent_at: sent });

  it("gives a piece whose text changed after the cursor", () => {
    const rows = [row("a", "2026-12-01T06:00:00Z")];
    expect(changedSince(rows, [live("a", "2026-11-01T00:00:00Z")], since)).toHaveLength(1);
  });

  it("gives an old piece that was sent to this brand after the cursor", () => {
    const rows = [row("a", "2026-10-01T00:00:00Z")];
    expect(changedSince(rows, [live("a", "2026-12-01T06:00:00Z")], since)).toHaveLength(1);
  });

  it("holds back a piece the brand already has and nobody touched", () => {
    const rows = [row("a", "2026-10-01T00:00:00Z")];
    expect(changedSince(rows, [live("a", "2026-10-01T00:00:00Z")], since)).toEqual([]);
  });

  it("holds back a piece with no sending at all", () => {
    expect(changedSince([row("a", "2026-10-01T00:00:00Z")], [], since)).toEqual([]);
  });
});

describe("the kinds a brand can be sent", () => {
  it("includes education, which is syndicated like the other two", () => {
    // Education is free and public, but it is still a paid brand's feed:
    // a kind missing here could never be sent, withdrawn, or counted.
    expect(isKind("article")).toBe(true);
    expect(isKind("insight")).toBe(true);
    expect(isKind("education")).toBe(true);
    expect(isKind("post")).toBe(false);
  });

  it("offers education only to a brand licensed for it", () => {
    const licensed = brand({ id: "b-edu", features: ["articles", "education"] });
    const not = brand({ id: "b-news", features: ["articles"] });
    const now = new Date("2026-12-06T00:00:00Z");
    expect(eligible([licensed, not], "education", now).map((b) => b.id)).toEqual(["b-edu"]);
  });
});
