import { justReleased } from "@/lib/macro/calendar";
import { makeMalay } from "@/lib/i18n/content";
import { compileContext } from "./compile";
import { createDraft } from "./store";
import { TOPICS, topicByEvent } from "./topics";
import { INSIGHT_MODEL, writeInsight } from "./write";

/**
 * The sweep that has a draft waiting whenever a number lands.
 *
 * Writing an insight was never the slow part; starting one was. CPI comes
 * out at half past eight in New York, which is half past nine at night in
 * Malaysia, and by the time Asri is at a desk the release is yesterday's.
 * This runs after the macro job has fetched the new figures and writes
 * everything the data can carry — what the data says, what the market
 * expected, what the wire is saying, where the funds are, the risks, what
 * to watch. It stops there.
 *
 * It does not make the call. The direction for gold is Asri's judgement
 * and it reaches brands under his name, so a draft waits with `direction`
 * null until he opens it and gives one; only then is the prediction
 * written. A sweep that guessed would be putting words in his mouth, and
 * the prompt it uses does not even name the section.
 *
 * Safe to run repeatedly: a draft is unique per (topic, release instant),
 * so a second run over the same window writes nothing.
 */

/** How far back a run looks. Wide enough to survive a run that never happened. */
export const LOOKBACK_HOURS = 20;

export type PrepareResult = {
  due: number;
  written: { topic: string; id: string }[];
  skipped: { topic: string; why: string }[];
};

/** Postgres says 23505 when the unique index refuses a second draft. */
function isDuplicate(error: unknown): boolean {
  return typeof error === "object" && error !== null && (error as { code?: string }).code === "23505";
}

function reason(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (typeof error === "object" && error !== null) {
    const e = error as { message?: unknown; code?: unknown };
    if (typeof e.message === "string") return e.message;
    if (typeof e.code === "string") return `error ${e.code}`;
  }
  return "unknown error";
}

/**
 * One prepared draft for a named topic, right now, whatever the calendar
 * says. This is the manual run: the scheduled sweep only fires in the
 * hours after a release, so without this there is no way to see what a
 * prepared draft looks like between releases, or to prepare one for a
 * topic whose release the calendar has not been extended to yet.
 *
 * `prepared_for` stays null, so it does not claim a release slot and does
 * not stop the sweep writing the real one later.
 */
export async function prepareTopic(slug: string, apiKey: string, now = new Date()): Promise<PrepareResult> {
  const topic = TOPICS.find((t) => t.slug === slug);
  if (!topic) return { due: 0, written: [], skipped: [{ topic: slug, why: "no such topic" }] };
  try {
    const context = await compileContext(topic, null, now.getTime());
    const article = await writeInsight(context, "en", apiKey);
    if (!article) {
      return { due: 1, written: [], skipped: [{ topic: topic.slug, why: "the writer's answer was not usable" }] };
    }
    const id = await createDraft({
      topic: topic.slug,
      direction: null,
      language: "en",
      notes: null,
      title: article.title,
      body: article.body,
      context,
      model: INSIGHT_MODEL,
      prepared_for: null,
    });
    await makeMalay("insight", id).catch((error) => console.error("insights: Malay version failed", { id, error }));
    return { due: 1, written: [{ topic: topic.slug, id }], skipped: [] };
  } catch (error) {
    console.error("insights: could not prepare a draft", { topic: topic.slug, error });
    return { due: 1, written: [], skipped: [{ topic: topic.slug, why: reason(error) }] };
  }
}

export async function prepareDrafts(apiKey: string, now = new Date()): Promise<PrepareResult> {
  const events = justReleased(now, LOOKBACK_HOURS);
  const result: PrepareResult = { due: events.length, written: [], skipped: [] };

  for (const event of events) {
    const topic = topicByEvent(event.kind);
    if (!topic) {
      result.skipped.push({ topic: event.kind, why: "no topic covers this release" });
      continue;
    }
    try {
      // No call: compileContext and the writer both read that as "not given
      // yet", and the article is written without a direction anywhere in it.
      const context = await compileContext(topic, null, now.getTime());
      const article = await writeInsight(context, "en", apiKey);
      if (!article) {
        result.skipped.push({ topic: topic.slug, why: "the writer's answer was not usable" });
        continue;
      }
      const id = await createDraft({
        topic: topic.slug,
        direction: null,
        language: "en",
        notes: null,
        title: article.title,
        body: article.body,
        context,
        model: INSIGHT_MODEL,
        prepared_for: event.at.toISOString(),
      });
      result.written.push({ topic: topic.slug, id });
      // The Malay version is worth having early, and a failure here leaves
      // the English draft exactly as it is for Asri to retry.
      await makeMalay("insight", id).catch((error) =>
        console.error("insights: Malay version failed", { id, error }),
      );
    } catch (error) {
      if (isDuplicate(error)) {
        result.skipped.push({ topic: topic.slug, why: "already prepared" });
        continue;
      }
      // One topic failing must not cost the others their draft.
      console.error("insights: could not prepare a draft", { topic: topic.slug, error });
      result.skipped.push({ topic: topic.slug, why: reason(error) });
    }
  }

  return result;
}
