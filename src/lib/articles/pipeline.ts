import { upcoming } from "@/lib/macro/calendar";
import { readStory, type FeedItem } from "@/lib/terminal/store";
import { drawIllustration, gatewayToken } from "./image";
import { createArticle, readArticle, updateArticle, uploadImage } from "./store";
import { categoryFor, slugFor } from "./types";
import { ARTICLE_MODEL, writeArticle, type StoryInput } from "./write";

/**
 * From a wire story to a draft article with its picture. The text is saved
 * first; the picture follows, and if drawing it fails the draft keeps no
 * picture and says why, so Asri can try again from its page.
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

async function attachPicture(id: string, prompt: string): Promise<string | null> {
  const token = await gatewayToken();
  if (!token) return "AI_GATEWAY_API_KEY is not set, so no picture was drawn.";
  try {
    const picture = await drawIllustration(prompt, token);
    const ext = picture.contentType === "image/png" ? "png" : "jpg";
    const url = await uploadImage(`${id}/${Date.now()}.${ext}`, picture.bytes, picture.contentType);
    await updateArticle(id, { image_url: url, image_model: picture.model });
    return null;
  } catch (error) {
    console.error("articles: picture failed", error);
    // Our own gateway messages carry only a status code, so they are safe to show.
    const why = error instanceof Error && error.message.startsWith("AI Gateway") ? ` (${error.message})` : "";
    return `The picture could not be drawn just now${why}. Try again from the article.`;
  }
}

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
  return { ok: true, id, imageError: await attachPicture(id, article.imagePrompt) };
}

export async function redrawPicture(id: string, prompt?: string): Promise<string | null> {
  const article = await readArticle(id);
  if (!article) return "That article no longer exists.";
  const subject = prompt?.trim() || article.image_prompt;
  if (!subject) return "There is no picture prompt to draw from.";
  if (prompt?.trim()) await updateArticle(id, { image_prompt: subject });
  return attachPicture(id, subject);
}
