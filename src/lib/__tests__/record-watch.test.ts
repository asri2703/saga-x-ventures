import { expect, test } from "vitest";
import { STALE_AFTER_MS, watchFeed, type Reading } from "@/lib/record-watch";

/**
 * When to tell the owner the record feed has stopped.
 *
 * The feed died once and stayed dead for nine days without anybody
 * noticing, because a dead feed and a quiet market look the same on the
 * page: the last reading just sits there. These tests are about the two
 * ways a watchdog fails its job — saying nothing when it should speak, and
 * saying the same thing every hour until it is ignored.
 */

const NOW = new Date("2026-12-05T12:00:00Z");

function ago(hours: number): Date {
  return new Date(NOW.getTime() - hours * 60 * 60 * 1000);
}

function reading(login: number, newest: Date | null): Reading {
  return { login, label: `A${login}`, newest };
}

test("an account that reported recently is not stale", () => {
  const out = watchFeed({
    readings: [reading(1, ago(1))],
    alerted: new Set(),
    now: NOW,
  });
  expect(out.stale).toEqual([]);
  expect(out.newlyStale).toEqual([]);
  expect(out.recovered).toEqual([]);
});

test("three missed hourly reports is the line, and the line is not stale", () => {
  // The EA posts hourly, so the threshold is three missed posts rather than
  // one: a single restart, a deploy, or a broker disconnect at the top of
  // the hour must not produce an email. Exactly at the threshold the feed
  // is still given the benefit of the doubt.
  const atLine = watchFeed({
    readings: [reading(1, new Date(NOW.getTime() - STALE_AFTER_MS))],
    alerted: new Set(),
    now: NOW,
  });
  expect(atLine.newlyStale).toEqual([]);

  const past = watchFeed({
    readings: [reading(1, new Date(NOW.getTime() - STALE_AFTER_MS - 1))],
    alerted: new Set(),
    now: NOW,
  });
  expect(past.newlyStale.map((r) => r.login)).toEqual([1]);
});

test("an account that has never reported is stale", () => {
  // A configured account with no reading renders the "the line starts the
  // day this account's feed is connected" note, which a reader cannot tell
  // apart from an account that is simply new. Silence here would let a
  // never-connected account sit on the page indefinitely.
  const out = watchFeed({
    readings: [reading(1, null)],
    alerted: new Set(),
    now: NOW,
  });
  expect(out.newlyStale.map((r) => r.login)).toEqual([1]);
});

test("an account already reported stale is not reported again", () => {
  const out = watchFeed({
    readings: [reading(1, ago(20))],
    alerted: new Set([1]),
    now: NOW,
  });
  expect(out.stale.map((r) => r.login)).toEqual([1]);
  expect(out.newlyStale).toEqual([]);
});

test("an account that comes back is reported recovered, once", () => {
  const back = watchFeed({
    readings: [reading(1, ago(1))],
    alerted: new Set([1]),
    now: NOW,
  });
  expect(back.recovered.map((r) => r.login)).toEqual([1]);

  const after = watchFeed({
    readings: [reading(1, ago(1))],
    alerted: new Set(),
    now: NOW,
  });
  expect(after.recovered).toEqual([]);
});

test("a quiet run has nothing to say", () => {
  const out = watchFeed({
    readings: [reading(1, ago(1)), reading(2, ago(2))],
    alerted: new Set(),
    now: NOW,
  });
  expect(out.newlyStale).toEqual([]);
  expect(out.recovered).toEqual([]);
});

test("one run can carry both a failure and a recovery", () => {
  const out = watchFeed({
    readings: [reading(1, ago(20)), reading(2, ago(1))],
    alerted: new Set([2]),
    now: NOW,
  });
  expect(out.newlyStale.map((r) => r.login)).toEqual([1]);
  expect(out.recovered.map((r) => r.login)).toEqual([2]);
});

test("a login that was alerted and is no longer configured is left alone", () => {
  // Removing an account from the list is a decision, not a recovery, and
  // reporting it as one would claim a feed came back that nobody is
  // watching. Its stale row is the route's to clean up, not this function's
  // to narrate.
  const out = watchFeed({
    readings: [reading(1, ago(1))],
    alerted: new Set([99]),
    now: NOW,
  });
  expect(out.recovered).toEqual([]);
});
