/**
 * The claims guard, as a function.
 *
 * `src/lib/__tests__/claims.test.ts` walks this repository's files and fails
 * the build when one states a win rate, a guaranteed return or a profit  claims-guard: allow
 * figure. That covers every word on the site while every word is committed.
 *
 * It stops covering everything the moment a model writes a guide into
 * Supabase: that text is never a file, so the scan never sees it. This module
 * holds the same pattern so a draft can be checked before it is saved. The
 * two must stay one pattern — a file guard and a runtime guard that disagree
 * about what is allowed is worse than having only one, because it reads as
 * covered.
 *
 * Every line here that spells out a banned phrase carries the per-line
 * escape hatch the file guard honours; without it this module would fail the
 * guard it implements.
 */

/**
 * Win rates, guarantees, profit figures and accuracy percentages.  claims-guard: allow
 *
 * Copied verbatim from the file guard. Not exported from the test, because
 * production code importing a test file is a worse coupling than two copies
 * held together by the test below it.
 *
 * No `g` flag on purpose: a global regex keeps `lastIndex` between calls, so
 * a module-level pattern reused across requests would answer "clean" on every
 * other call.
 */
export const PERFORMANCE_CLAIM = // claims-guard: allow
  /win[-\s]?rate|guarantee[ds]?\b|guaranteeing|profit\s+(of|up to)|\d\s?%\s*(accura|win|success)|accuracy\s+(rate|of)/i; // claims-guard: allow

/**
 * Every banned phrase in a piece of text, as written.
 *
 * Returns the matches rather than a boolean so the desk can show Asri what
 * tripped it: "this draft makes a performance claim" sends him hunting,
 * while "win rate" tells him where to look.  claims-guard: allow
 */
export function claimsIn(text: string): string[] {
  const found: string[] = [];
  // A fresh global regex per call, so nothing is carried between calls.
  const scanner = new RegExp(PERFORMANCE_CLAIM.source, "gi");
  for (const match of text.matchAll(scanner)) found.push(match[0]);
  return found;
}
