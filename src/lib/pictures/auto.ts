import { ARTICLE_CATEGORIES, type ArticleCategory } from "@/lib/articles/types";
import { goldBars } from "@/lib/prices/gold";
import { drawChart, type Direction } from "./chart";
import { findOfficialPhoto, institutionFor, type Institution } from "./official";
import { savePicture, storeFile } from "./store";

/**
 * The picture an automatic article gets, with no AI and nothing copied:
 *
 *  1. a story about the Fed, the White House or the Treasury gets an official
 *     US government photo, which is public domain, credited and linked;
 *  2. anything else, or when no such photo is found, gets a chart of gold's
 *     real 15-minute closes around the story, drawn by HQ (or, until the
 *     price reporter runs, a plain XAUUSD card).
 *
 * Asri can still swap it on the desk for an upload, a library photo or an
 * AI drawing. Returns a message when no picture could be set, else null.
 */

const NAMES: Record<Institution, string> = {
  fed: "the Federal Reserve",
  "white-house": "the White House",
  treasury: "the US Treasury",
};

const clock = (d: Date) =>
  d.toLocaleTimeString("en-GB", { timeZone: "Asia/Kuala_Lumpur", hour: "2-digit", minute: "2-digit" });

/** A small stable number from an id, to vary which photo a search returns. */
export function seedOf(id: string): number {
  let n = 0;
  for (const ch of id) n = (n * 31 + ch.charCodeAt(0)) % 9973;
  return n;
}

export async function autoPicture(
  id: string,
  story: { text: string; at: Date; category: ArticleCategory; direction: Direction },
): Promise<string | null> {
  try {
    const who = institutionFor(story.text);
    if (who) {
      const photo = await findOfficialPhoto(who, seedOf(id));
      if (photo) {
        await savePicture("article", id, {
          image_url: photo.url,
          image_source: "wikimedia",
          image_credit: photo.credit.slice(0, 160),
          image_link: photo.link,
          image_model: null,
          image_alt: `Official photo of ${NAMES[who]}.`,
        });
        return null;
      }
    }

    const to = new Date(Math.min(Date.now(), story.at.getTime() + 6 * 3_600_000));
    const bars = await goldBars(new Date(story.at.getTime() - 18 * 3_600_000), to);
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
