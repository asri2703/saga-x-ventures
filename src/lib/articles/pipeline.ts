import { upcoming } from "@/lib/macro/calendar";
import { readStory, type FeedItem } from "@/lib/terminal/store";
import { makeMalay } from "@/lib/i18n/content";
import { autoPicture } from "@/lib/pictures/auto";
import { createArticle } from "./store";
import { categoryFor, slugFor } from "./types";
import { ARTICLE_MODEL, writeArticle, type StoryInput } from "./write";

/**
 * From a wire story to a draft article with its picture and Malay version.
 * The English is saved first; the picture and the Malay follow side by side,
 * and if either fails the draft keeps going and says why, so Asri can try
 * again from its page.
 */

const KL = "Asia/Kuala_Lumpur";
const when = (d: Date) =>
  d.toLocaleString("en-GB", { timeZone: KL, weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

export function storyInput(story: FeedItem, now: Date): StoryInput {
  return {
    headline: story.headline,
    publishedAt: `${when(new Date(story.published_at))} MYT`,
    impact: story.impact,
    brief: story.brief,
    summary: story.summary,
    sources: story.sources.map((s) => `${s.outlet}: ${s.headline}`).slice(0, 12),
    moves: (story.assets ?? []).map((a) => `${a.symbol} ${a.direction}`).join(", "),
    upcoming: upcoming(now, 7).map((e) => `${e.name}, ${when(e.at)} MYT`),
  };
}

export type DraftResult = { ok: true; id: string; imageError: string | null } | { ok: false; error: string };


export async function draftFromStory(storyId: string): Promise<DraftResult> {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) return { ok: false, error: "ANTHROPIC_API_KEY is not set here, so the writer cannot run." };
  const story = await readStory(storyId);
  if (!story) return { ok: false, error: "That story is no longer on the wire." };

  const article = await writeArticle(storyInput(story, new Date()), apiKey);
  if (!article) return { ok: false, error: "The writer's answer was not usable. Try again." };

  const id = await createArticle({
    slug: slugFor(article.title, crypto.randomUUID()),
    category: categoryFor(story.category),
    title: article.title,
    body: article.body,
    image_url: null,
    image_prompt: article.imagePrompt,
    image_alt: article.imageAlt,
    story_id: story.id,
    model: ARTICLE_MODEL,
    image_model: null,
  });
  // Picture and Malay version side by side; neither failing loses the draft.
  // The picture is an official photo or a chart, never AI: see pictures/auto.ts.
  const gold = (story.assets ?? []).find((a) => a.symbol === "XAUUSD")?.direction ?? null;
  const [imageError] = await Promise.all([
    autoPicture(id, {
      text: [story.headline, article.title, article.body.dek].join(" "),
      at: new Date(story.published_at),
      category: categoryFor(story.category),
      direction: gold,
      article: { title: article.title, body: article.body },
    }),
    makeMalay("article", id).catch((e) => console.error("articles: Malay version failed", e)),
  ]);
  return { ok: true, id, imageError };
}
