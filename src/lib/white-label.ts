/**
 * The names that may never reach a brand.
 *
 * A brand pays so the work reads as its own, so nothing we hand over may
 * name us — and nothing may name another brand either, because one piece
 * goes to several of them and none wants to post a rival's name.
 *
 * Everything else bound for a brand is written by a model from a prompt,
 * and src/lib/__tests__/white-label.test.ts checks those prompts and the
 * payload at test time. A social caption is the exception: Asri types it
 * by hand at the desk and it is posted verbatim, so it needs a check that
 * runs when he saves rather than when the suite does.
 *
 * This lives outside src/lib/brands on purpose. That directory is scanned
 * for our own domain in shipped code, and the pattern below would trip it.
 */
export const OUR_NAMES = /saga\s*x|sagaxventures|mastery\s*signal|asri/i;

/** True when the text names us or one of our brands. */
export function namesUs(text: string): boolean {
  return OUR_NAMES.test(text);
}
