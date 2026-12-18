import type { Article } from "@/lib/articles/types";
import { readStory } from "@/lib/terminal/store";
import { postArticleToSocial, postedChannels, socialConfig, type SocialResult } from "./buffer";
import { articleCard, type Gold } from "./card";

/** Gold's direction as the screen called it for the article's story, or null. */
async function storyGold(storyId: string | null): Promise<Gold | null> {
  if (!storyId) return null;
  try {
    const story = await readStory(storyId);
    const d = (story?.assets ?? []).find((a) => a.symbol === "XAUUSD")?.direction;
    return d === "up" || d === "down" ? d : d ? "flat" : null;
  } catch {
    return null;
  }
}

/**
 * Sends a just-published article to social: draws its card (card.tsx) and
 * posts it through Buffer (buffer.ts). The card is made only when there is a
 * channel left to post to, and the article's own picture is used when the
 * card cannot be made. Never throws: the article is published either way.
 */
export async function shareArticle(
  a: Pick<
    Article,
    "id" | "title" | "body" | "category" | "published_at" | "image_url" | "image_source" | "image_credit" | "social_caption" | "story_id"
  >,
  env: Record<string, string | undefined> = process.env,
): Promise<SocialResult[]> {
  const base = { id: a.id, title: a.title, dek: a.body.dek, socialCaption: a.social_caption, imageUrl: a.image_url };
  const config = socialConfig(env);
  if ("off" in config) return postArticleToSocial(base, env);
  const done = await postedChannels(a.id);
  if (config.channelIds.every((c) => done.has(c))) return postArticleToSocial(base, env);
  const card = await articleCard(a, { link: config.link, storyGold: await storyGold(a.story_id), env });
  return postArticleToSocial({ ...base, imageUrl: card ?? a.image_url }, env);
}
