/**
 * Pure rules for the pictures on articles, insights and education guides:
 * where a picture came from, how it is credited, and which uploads are
 * accepted. One set of rules for all three, so a guide gets the upload, AI
 * and photo-library sources without any picture code of its own.
 */

export type PictureKind = "article" | "insight" | "education";
export type PictureSource = "ai" | "upload" | "unsplash" | "pexels" | "wikimedia" | "chart";

export function isPictureKind(v: string): v is PictureKind {
  return v === "article" || v === "insight" || v === "education";
}

/** Vercel functions take at most 4.5 MB per request; leave room for the form. */
export const MAX_UPLOAD_BYTES = 4 * 1024 * 1024;

/** The image type, read from the file's first bytes rather than its name. */
export function sniffImage(bytes: Uint8Array): "image/jpeg" | "image/png" | "image/webp" | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return "image/png";
  if (
    bytes.length >= 12 &&
    String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3]) === "RIFF" &&
    String.fromCharCode(bytes[8], bytes[9], bytes[10], bytes[11]) === "WEBP"
  ) {
    return "image/webp";
  }
  return null;
}

export const EXTENSION = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" } as const;

/**
 * The line printed under a picture. AI pictures always say so; library
 * photos carry the photographer and library their terms ask for; an upload
 * shows the credit Asri typed, if any.
 */
export function pictureCaption(source: string | null, credit: string | null): string | null {
  const who = credit?.trim() || "";
  switch (source) {
    case "ai":
      return "AI illustration";
    case "unsplash":
      return who ? `Photo: ${who} / Unsplash` : "Photo: Unsplash";
    case "pexels":
      return who ? `Photo: ${who} / Pexels` : "Photo: Pexels";
    case "wikimedia":
      return who ? `Photo: ${who}` : "Photo: Wikimedia Commons";
    case "upload":
      return who ? `Photo: ${who}` : null;
    case "chart":
      return who ? `Chart: ${who}` : null;
    default:
      return null;
  }
}

/** A starting prompt for an insight's picture, from its topic and Asri's call. */
export function insightPicturePrompt(topicName: string, direction: "up" | "down" | "flat"): string {
  const mood =
    direction === "up"
      ? "a warm, rising mood, gold catching the light"
      : direction === "down"
        ? "a cool, heavy mood, gold in shadow"
        : "a balanced, waiting mood, still water and even light";
  return `A scene that stands for the US ${topicName} and its pull on gold and the dollar: gold bars, a trading desk glow and the US capital's skyline at dusk, ${mood}.`;
}

/** A starting search for the photo library: a few plain words from the text. */
export function photoQuery(text: string): string {
  return text
    .replace(/[^\p{L}\p{N}\s-]/gu, " ")
    .split(/\s+/)
    .filter((w) => w.length > 2)
    .slice(0, 5)
    .join(" ");
}
