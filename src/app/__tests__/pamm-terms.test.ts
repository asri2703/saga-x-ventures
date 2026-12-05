import fs from "node:fs";
import { expect, test } from "vitest";

/**
 * What /pamm must and must not say.
 *
 * This file guarded /copytrade until December 2026, and most of what it
 * protected moved across unchanged: the share read from config rather than
 * typed into a sentence, no claim about an outcome, no rule about losses
 * that nobody has agreed, and the steps in the order the broker needs them.
 *
 * One thing is new and it is the reason the page was rewritten rather than
 * relabelled. In copytrade the money never left the reader's own account,
 * and the page said so in several places. In PAMM it moves into the master
 * account. Every sentence promising otherwise had to go, and the guards
 * below are what stop one coming back in a tidy-up: a page that still says
 * "your funds remain with your broker" while asking for a transfer is not
 * out of date, it is untrue.
 */

const SOURCE = fs.readFileSync("src/app/(site)/pamm/page.tsx", "utf8");
const FLAT = SOURCE.replace(/\s+/g, " ");

test("the page says the money moves into the master account", () => {
  // The one fact a reader must not discover at the broker's screen.
  expect(FLAT).toMatch(/transfers into the master account|into the master account/i);
});

test("the page never promises the money stays in the reader's own account", () => {
  // Copytrade's promise, true there and false here. Each of these is a
  // sentence that stood on this page before December 2026.
  expect(FLAT).not.toMatch(/funds remain with your broker/i);
  expect(FLAT).not.toMatch(/money stays with you/i);
  expect(FLAT).not.toMatch(/never ask for your money/i);
  expect(FLAT).not.toMatch(/withdraw any time, straight from it/i);
});

test("the page says who can and cannot move the money", () => {
  // Permission to trade is not permission to withdraw, and the difference
  // is the whole trust question of a pooled account.
  expect(FLAT).toMatch(/cannot withdraw it|not something that permission allows/i);
});

test("the page does not describe a cent account", () => {
  // PAMM runs on a standard account: what you deposit is the number you
  // see. The cent warning belonged to copytrade and would now mislead.
  expect(FLAT).not.toMatch(/cent account/i);
  expect(FLAT).not.toMatch(/hundred times/i);
});

test("the page states the risk rather than softening it", () => {
  expect(FLAT).toMatch(/leveraged/i);
  expect(FLAT).not.toMatch(/low[-\s]risk|safe investment|no risk/i);
});

test("the page states what it costs", () => {
  expect(FLAT).toMatch(/profit, settled monthly/i);
  expect(FLAT).toContain("formatPct(pamm.masterSharePct)");
});

test("the rate is read from config, never typed into the prose", () => {
  // A share written into a sentence is a second copy of a number that will
  // be changed in one place — and it is the number a reader acts on.
  expect(FLAT).not.toMatch(/\b30\s?%/);
  expect(FLAT).not.toMatch(/exampleSplit/);
});

test("the minimum is read from config too", () => {
  expect(FLAT).toContain("pamm.minimumUsd");
  expect(FLAT).not.toMatch(/\$\s?100\b/);
});

test("the page does not describe how a loss is carried", () => {
  // High-water marks, gross against net, loss recovery: real terms of a
  // real profit share, none of them settled. Writing one down before it is
  // agreed states a rule the owner has not made.
  expect(FLAT).not.toMatch(/high[-\s]?water|gross|net of|recovered/i);
});

test("the page makes no claim about an outcome", () => {
  expect(FLAT).not.toMatch(
    /turn .{0,20}into|grow your|could (make|earn)|per day|daily target|a day\b/i,
  );
});

test("joining comes after funding, because the broker requires it", () => {
  // The PAMM portal cannot take an account with no money in it. A visitor
  // sent to join first meets a screen that does nothing and assumes it is
  // broken.
  const fund = FLAT.indexOf("Fund your account");
  const join = FLAT.indexOf("Join the PAMM");
  expect(fund).toBeGreaterThan(-1);
  expect(join).toBeGreaterThan(fund);
});

test("the hero's call to action starts the process rather than skipping it", () => {
  // Anchored on the end of the hero's own section: a missing anchor makes
  // indexOf return -1, which slices a guard down to nothing without failing.
  const heroEnds = FLAT.indexOf("What is PAMM");
  expect(heroEnds).toBeGreaterThan(-1);
  const hero = FLAT.slice(FLAT.indexOf("<h1"), heroEnds);
  expect(hero).toContain('href="#steps"');
  expect(hero).not.toContain("pamm-join");
});

test("the record section says where its figures come from", () => {
  // The note lives in the panel each account's record is drawn with; the
  // page must still be the one drawing it.
  const panel = fs.readFileSync("src/components/record-panel.tsx", "utf8");
  expect(FLAT).toContain("<RecordPanel");
  expect(panel).toMatch(/MT5 terminal/);
  expect(panel).toMatch(/deposits and withdrawals/);
});

test("the hero is drawn on graph paper, pinned to its own band", () => {
  // A sheet pinned to inset-0 inside a static parent spreads over the whole
  // page, and one inside a parent with no overflow rule bleeds past the
  // band's edge into the section below. Both only show up in a browser.
  const sheet = FLAT.indexOf("hero-grid");
  expect(sheet).toBeGreaterThan(-1);
  const opens = FLAT.slice(FLAT.lastIndexOf("<Section", sheet), sheet);
  expect(opens).toContain("relative");
  expect(opens).toContain("overflow-hidden");
});
