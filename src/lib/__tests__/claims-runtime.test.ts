import fs from "node:fs";
import path from "node:path";
import { expect, test } from "vitest";
import { claimsIn, PERFORMANCE_CLAIM } from "@/lib/claims";

/**
 * The claims guard, at runtime.
 *
 * `claims.test.ts` walks files in this repository, which is the whole story
 * while every word on the site is committed. It stops being the whole story
 * the moment a model writes a guide into Supabase: that text never touches
 * the repo, so the file scan cannot see it, and a guide promising a win rate
 * would publish under Asri's name with nothing in its way.
 *
 * Same patterns, applied to a string instead of a file.
 */

test("it catches the claims the file guard catches", () => {
  expect(claimsIn("Our system has a 92% win rate")).not.toEqual([]);
  expect(claimsIn("This strategy offers guaranteed returns")).not.toEqual([]);
  expect(claimsIn("Expect a profit of 20% a month")).not.toEqual([]);
  expect(claimsIn("97% accuracy on gold")).not.toEqual([]);
});

test("it leaves honest teaching alone", () => {
  // The whole point of the section. A guard that fires on ordinary
  // explanation would make Asri stop reading it.
  expect(claimsIn("A standard lot is 100,000 units of the base currency.")).toEqual([]);
  expect(claimsIn("Risking 1% of the account means a loss of that much if the stop is hit.")).toEqual([]);
  expect(claimsIn("Most beginners lose money. Position size is why.")).toEqual([]);
  expect(claimsIn("70% stays with you")).toEqual([]);
});

test("it reads every part of a guide, not only its title", () => {
  // A model is far likelier to slip a claim into the fourth paragraph than
  // into the headline, so the check is over the whole piece.
  const found = claimsIn(
    [
      "What is copytrade?",
      "Following another account's trades.",
      "How it works",
      "You pick a master account and your platform mirrors it. Some vendors promise a 90% win rate; treat that as a reason to walk away.",
    ].join("\n"),
  );
  expect(found).not.toEqual([]);
});

test("the pattern itself is shared, not copied", () => {
  expect(PERFORMANCE_CLAIM.test("A 92% win rate")).toBe(true);
  expect(PERFORMANCE_CLAIM.test("Price on enquiry")).toBe(false);
});

test("the file guard and the runtime guard are the same pattern, character for character", () => {
  // The one failure this pair can have that nothing else would notice:
  // somebody widens the file guard, the runtime guard keeps the old
  // pattern, and a model's draft slips through a phrase the repo would
  // have rejected. Comparing the sources is the only way to be sure, since
  // production code must not import a test file.
  const guard = fs.readFileSync(path.join(process.cwd(), "src/lib/__tests__/claims.test.ts"), "utf8");
  const literal = /const PERFORMANCE_CLAIM\s*=\s*(\/[\s\S]*?\/i);/.exec(guard);
  expect(literal, "the file guard no longer declares PERFORMANCE_CLAIM as a regex literal").not.toBeNull();
  const theirs = literal![1].replace(/\s*\/\/.*$/gm, "").trim();
  expect(theirs).toBe(`/${PERFORMANCE_CLAIM.source}/i`);
});

test("a repeated check gives the same answer", () => {
  // A /g regex carries lastIndex between calls, so a module-level pattern
  // reused across requests can say "clean" on every other call. This test
  // is the only thing that would notice.
  const text = "A 92% win rate";
  expect(claimsIn(text)).toEqual(claimsIn(text));
  expect(PERFORMANCE_CLAIM.test(text)).toBe(PERFORMANCE_CLAIM.test(text));
});
