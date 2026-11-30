import { describe, expect, it } from "vitest";
import { releases, stateOf, type Signal } from "@/lib/admin/overview";

/**
 * The desk's first page says whether the machines are running. The judgement
 * it makes — fine, late, or broken — is the part worth pinning down: a job
 * that misses one run is not the same as one that has stopped, and the page
 * must not cry about the first or stay quiet about the second.
 */

const hourly: Signal = { name: "MT5 feed", what: "Account readings", at: null, quietHours: 2 };
const at = (now: Date, hoursAgo: number) => new Date(now.getTime() - hoursAgo * 3_600_000).toISOString();

describe("stateOf", () => {
  const now = new Date("2026-12-01T12:00:00Z");

  it("is fine inside the quiet window", () => {
    expect(stateOf({ ...hourly, at: at(now, 1) }, now)).toBe("ok");
    expect(stateOf({ ...hourly, at: at(now, 2) }, now)).toBe("ok");
  });

  it("is late when one run is missed, not broken", () => {
    expect(stateOf({ ...hourly, at: at(now, 3) }, now)).toBe("late");
  });

  it("is silent once the quiet window has passed twice over", () => {
    expect(stateOf({ ...hourly, at: at(now, 5) }, now)).toBe("silent");
    // The real failure this page exists for: the EA stopped days ago.
    expect(stateOf({ ...hourly, at: at(now, 120) }, now)).toBe("silent");
  });

  it("calls a machine that has never reported silent, not late", () => {
    expect(stateOf(hourly, now)).toBe("silent");
  });

  it("gives a weekly job a week of room", () => {
    const weekly: Signal = { name: "Smart Money", what: "CFTC", at: at(now, 100), quietHours: 192 };
    expect(stateOf(weekly, now)).toBe("ok");
  });
});

describe("releases", () => {
  const now = new Date("2026-12-01T00:00:00Z");

  it("gives the next few releases, soonest first", () => {
    const next = releases(now, 40, 3);
    expect(next.length).toBeGreaterThan(0);
    const times = next.map((r) => new Date(r.at).getTime());
    expect([...times].sort((a, b) => a - b)).toEqual(times);
    expect(times[0]).toBeGreaterThan(now.getTime());
  });

  it("says which releases HQ writes an insight for", () => {
    // Every release on the calendar has a topic behind it, or the sweep would
    // have nothing to write when it lands.
    expect(releases(now, 40, 3).every((r) => r.written)).toBe(true);
  });

  it("asks for no more than it is given", () => {
    expect(releases(now, 40, 2)).toHaveLength(2);
  });
});
