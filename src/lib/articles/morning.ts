import { malaysiaDay } from "@/lib/brands/types";
import { readFeed, type FeedItem } from "@/lib/terminal/store";
import { articlePreparedOn, markPrepared, storiesWithArticles } from "./store";
import { draftFromStory } from "./pipeline";

/**
 * The morning article.
 *
 * Asri's hardest daily question was not how to write one but which story to
 * write about: the desk showed a day of wire and left the choosing to him.
 * This job makes the choice once, before seven, and leaves a finished draft —
 * English, picture and Malay — waiting on the desk.
 *
 * It never publishes. A wire story can be wrong or move on within the hour,
 * and an article that has reached every brand cannot be called back, so the
 * last word stays Asri's exactly as it does for the call on gold.
 */

export const LOOKBACK_HOURS = 24;

const IMPACT = { high: 3, medium: 2, low: 1 } as const;
const rank = (story: FeedItem) => IMPACT[story.impact as keyof typeof IMPACT] ?? 0;

/**
 * The strongest story nobody has written yet, or nothing.
 *
 * Strength first and freshness only to break a tie: a quiet morning should
 * leave the desk empty rather than spend a day's attention on the loudest of
 * a weak field.
 */
export function pickStory(stories: FeedItem[], written: Set<string>): FeedItem | null {
  const open = stories.filter((story) => !written.has(story.id));
  if (open.length === 0) return null;
  return open.reduce((best, story) => {
    const byImpact = rank(story) - rank(best);
    if (byImpact !== 0) return byImpact > 0 ? story : best;
    return new Date(story.last_update_at).getTime() > new Date(best.last_update_at).getTime() ? story : best;
  });
}

export type MorningResult = {
  day: string;
  /** The draft's id, when one was written. */
  wrote: string | null;
  /** Why nothing was written, in the words the scheduler's log should carry. */
  why: string | null;
};

export async function prepareMorningArticle(now: Date = new Date()): Promise<MorningResult> {
  const day = malaysiaDay(now);
  if (await articlePreparedOn(day)) {
    return { day, wrote: null, why: "Today's article has already been written." };
  }

  const stories = await readFeed({
    since: new Date(now.getTime() - LOOKBACK_HOURS * 3_600_000),
    minImpact: "medium",
    limit: 30,
  });
  const written = stories.length > 0 ? await storiesWithArticles(stories.map((s) => s.id)) : new Set<string>();
  const story = pickStory(stories, written);
  if (!story) {
    return { day, wrote: null, why: "Nothing on the wire worth an article, or every story already has one." };
  }

  const draft = await draftFromStory(story.id);
  if (!draft.ok) return { day, wrote: null, why: draft.error };

  // The day is claimed after the draft exists, and the claim can lose: a
  // second run that raced this one has already written today's. The draft
  // stays either way — it is a real article, just not the one holding the
  // day — and the desk shows it like any other.
  const claimed = await markPrepared(draft.id, day);
  return {
    day,
    wrote: draft.id,
    why: claimed ? null : "Another run had already written today's article; this one waits as an ordinary draft.",
  };
}
