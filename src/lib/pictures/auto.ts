import { ARTICLE_CATEGORIES, type ArticleBody, type ArticleCategory } from "@/lib/articles/types";
import { goldBars } from "@/lib/prices/gold";
import { imageKeys } from "@/lib/terminal/images";
import { drawChart, type Bar, type Direction } from "./chart";
import { findTopicPhoto } from "./official";
import { savePicture, storeFile } from "./store";
import {
  brandName,
  findUnsplashPhoto,
  photoDataUri,
  usedPhotos,
  photoQueries,
  summariseForThumb,
  thumbTextFrom,
} from "./thumb-content";
import { drawThumbnail, type ThumbGold } from "./thumbnail";

/**
 * The picture an automatic article gets, with no AI and nothing copied.
 *
 * Since 19 Dec 2026 it is a 16:9 news thumbnail in the style Asri chose
 * (thumbnail.tsx): the headline and one key word in slanted bands over a
 * real photo of the story's subject, chosen per topic from Unsplash (an oil
 * tanker for Hormuz and oil sanctions, Tokyo for the BOJ, the Capitol for
 * Washington...), else from Wikimedia Commons, else no photo. The photo is
 * credited on the picture and in the caption. If the thumbnail cannot be
 * drawn, the older picture below is used:
 *
 *  1. a story with a clear subject (the Fed, the BOJ, the Strait of Hormuz,
 *     oil shipping...) gets a real photo of it from Wikimedia Commons, taken
 *     only under public domain, CC0 or CC BY, credited and linked
 *     (official.ts, findTopicPhoto);
 *  2. anything else, or when no such photo is found, gets a chart of gold's
 *     real 15-minute closes around the story, drawn by HQ (or, until the
 *     price reporter runs, a plain XAUUSD card).
 *
 * Asri can still swap it on the desk for an upload, a library photo or an
 * AI drawing. Returns a message when no picture could be set, else null.
 */

const clock = (d: Date) =>
  d.toLocaleTimeString("en-GB", { timeZone: "Asia/Kuala_Lumpur", hour: "2-digit", minute: "2-digit" });

/** A small stable number from an id, to vary which photo a search returns. */
export function seedOf(id: string): number {
  let n = 0;
  for (const ch of id) n = (n * 31 + ch.charCodeAt(0)) % 9973;
  return n;
}

const goldOf = (d: Direction): ThumbGold => (d === "up" ? "up" : d === "down" ? "down" : "flat");

type Story = {
  text: string;
  at: Date;
  category: ArticleCategory;
  direction: Direction;
  /** The article itself, for the thumbnail's words. */
  article?: { title: string; body: ArticleBody };
};

/** The thumbnail with a real photo; false when it could not be made, so the older picture is used. */
async function thumbnailPicture(id: string, story: Story, bars: Bar[]): Promise<boolean> {
  const article = story.article;
  if (!article) return false;
  const seed = seedOf(id);
  const keys = imageKeys();

  // A real photo of the subject that no article has used before (Asri, 19 Dec
  // 2026: rotate, never the same photo): Unsplash first, then a free Commons photo.
  const used = await usedPhotos();
  let photo: { url: string; credit: string; link: string; source: "unsplash" | "wikimedia"; label: string } | null = null;
  const unsplash = await findUnsplashPhoto(photoQueries(story.text, story.category), keys.unsplash, seed, used.unsplash);
  if (unsplash) photo = { ...unsplash, label: "the story's subject" };
  else {
    const commons = await findTopicPhoto(story.text, seed).catch(() => null);
    if (commons && !used.links.has(commons.link)) photo = { url: commons.url, credit: commons.credit, link: commons.link, source: "wikimedia", label: commons.topic.label };
  }
  const dataUri = photo ? await photoDataUri(photo.url) : null;
  if (photo && !dataUri) photo = null;

  const [words, brand] = await Promise.all([
    summariseForThumb(article, process.env.ANTHROPIC_API_KEY),
    brandName(),
  ]);
  const text = words ?? thumbTextFrom(article.title, story.category, goldOf(story.direction));
  const onPicture = photo ? (photo.source === "unsplash" ? `${photo.credit} / Unsplash` : photo.credit) : "";

  let picture;
  try {
    picture = await drawThumbnail({ text, brand, bars, photo: photo && dataUri ? { dataUri, credit: onPicture } : null });
  } catch (error) {
    // A photo the renderer cannot read still leaves the thumbnail without it.
    if (!photo) throw error;
    console.warn("pictures: thumbnail with photo failed, drawing it plain", error instanceof Error ? error.message : "");
    photo = null;
    picture = await drawThumbnail({ text, brand, bars, photo: null });
  }
  const url = await storeFile("article", id, picture.bytes, picture.type);
  const headline = `${text.line1}: ${text.keyword.toLowerCase()}`;
  await savePicture("article", id, {
    image_url: url,
    image_source: photo ? photo.source : "chart",
    image_credit: photo ? photo.credit.slice(0, 160) : null,
    image_link: photo ? photo.link : null,
    image_model: null,
    image_alt: photo
      ? `News thumbnail reading "${headline}", over a photo of ${photo.label}.`
      : `News thumbnail reading "${headline}", with gold (XAUUSD) candles.`,
  });
  return true;
}

export async function autoPicture(id: string, story: Story): Promise<string | null> {
  try {
    const to = new Date(Math.min(Date.now(), story.at.getTime() + 6 * 3_600_000));
    const bars = await goldBars(new Date(story.at.getTime() - 18 * 3_600_000), to).catch(() => [] as Bar[]);
    try {
      if (await thumbnailPicture(id, story, bars)) return null;
    } catch (error) {
      console.error("pictures: thumbnail failed, using the older picture", error);
    }

    // A real, freely licensed photo of what the story is about, when one fits.
    const photo = await findTopicPhoto(story.text, seedOf(id));
    if (photo) {
      await savePicture("article", id, {
        image_url: photo.url,
        image_source: "wikimedia",
        image_credit: photo.credit.slice(0, 160),
        image_link: photo.link,
        image_model: null,
        image_alt: `Photo of ${photo.topic.label}.`,
      });
      return null;
    }

    const section = ARTICLE_CATEGORIES[story.category] ?? "Gold";
    const picture = await drawChart({ bars, at: story.at, section, direction: story.direction });
    const url = await storeFile("article", id, picture.bytes, "image/png");
    await savePicture("article", id, {
      image_url: url,
      image_source: "chart",
      image_credit: picture.kind === "chart" ? "XAUUSD, 15-minute closes" : null,
      image_link: null,
      image_model: null,
      image_alt:
        picture.kind === "chart"
          ? `Chart of gold (XAUUSD) in 15-minute closes, with the news marked at ${clock(story.at)} Malaysia time.`
          : `XAUUSD card for a ${section.toLowerCase()} story.`,
    });
    return null;
  } catch (error) {
    console.error("pictures: automatic picture failed", error);
    return "No picture could be set automatically. Add one on the desk.";
  }
}
