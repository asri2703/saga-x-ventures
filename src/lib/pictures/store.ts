import { serviceClient } from "@/lib/supabase";
import { drawIllustration, gatewayToken } from "@/lib/articles/image";
import { imageKeys, isLibraryUrl, pingUnsplashDownload, type PhotoOption } from "@/lib/terminal/images";
import { EXTENSION, MAX_UPLOAD_BYTES, sniffImage, type PictureKind, type PictureSource } from "./rules";

/**
 * Sets the picture on an article, an insight or an education guide, from
 * any of its three
 * sources: drawn by AI, uploaded, or picked from a photo library. Drawn and
 * uploaded files live in the public article-images bucket; library photos
 * are hotlinked, as Unsplash, Pexels and Wikimedia ask.
 */

const TABLE: Record<PictureKind, string> = { article: "articles", insight: "insights", education: "education" };
const BUCKET = "article-images";

export type PicturePatch = {
  image_url: string | null;
  image_source: PictureSource | null;
  image_credit: string | null;
  image_link: string | null;
  image_model?: string | null;
  image_prompt?: string | null;
  image_alt?: string | null;
};

async function exists(kind: PictureKind, id: string): Promise<boolean> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return false;
  const { data, error } = await serviceClient().from(TABLE[kind]).select("id").eq("id", id).maybeSingle();
  if (error) throw error;
  return Boolean(data);
}

export async function savePicture(kind: PictureKind, id: string, patch: PicturePatch): Promise<void> {
  const { error } = await serviceClient()
    .from(TABLE[kind])
    .update({ ...patch, updated_at: new Date().toISOString() })
    .eq("id", id);
  if (error) throw error;
}

export async function storeFile(kind: PictureKind, id: string, bytes: Uint8Array, type: keyof typeof EXTENSION): Promise<string> {
  // Articles were here first and own the bucket root; every kind added
  // since gets its own folder, so one kind's files can never be confused
  // for another's when reading the bucket by hand.
  const folder = kind === "article" ? "" : `${kind === "insight" ? "insights" : "education"}/`;
  const path = `${folder}${id}/${Date.now()}.${EXTENSION[type]}`;
  const storage = serviceClient().storage.from(BUCKET);
  const { error } = await storage.upload(path, bytes, { contentType: type, upsert: true, cacheControl: "31536000" });
  if (error) throw error;
  return storage.getPublicUrl(path).data.publicUrl;
}

/** Draws a picture with AI. Returns a message for Asri when it cannot, else null. */
export async function drawPicture(kind: PictureKind, id: string, prompt: string): Promise<string | null> {
  const subject = prompt.trim().slice(0, 1200);
  if (!subject) return "Say what the picture should show.";
  if (!(await exists(kind, id))) return "That item no longer exists.";
  const token = await gatewayToken();
  if (!token) return "AI_GATEWAY_API_KEY is not set, so no picture was drawn.";
  try {
    const picture = await drawIllustration(subject, token);
    const type = sniffImage(picture.bytes) ?? "image/jpeg";
    const url = await storeFile(kind, id, picture.bytes, type);
    await savePicture(kind, id, {
      image_url: url,
      image_source: "ai",
      image_credit: null,
      image_link: null,
      image_model: picture.model,
      image_prompt: subject,
    });
    return null;
  } catch (error) {
    console.error("pictures: drawing failed", error);
    // Our own gateway messages carry only a status code, so they are safe to show.
    const why = error instanceof Error && error.message.startsWith("AI Gateway") ? ` (${error.message})` : "";
    return `The picture could not be drawn just now${why}. Try again.`;
  }
}

/** Stores an uploaded photo. Returns a message for Asri when it is refused, else null. */
export async function uploadPicture(
  kind: PictureKind,
  id: string,
  file: File,
  credit: string,
  alt: string,
): Promise<string | null> {
  if (file.size === 0) return "Choose a photo first.";
  if (file.size > MAX_UPLOAD_BYTES) return "That photo is over 4 MB. Save a smaller copy and try again.";
  const bytes = new Uint8Array(await file.arrayBuffer());
  const type = sniffImage(bytes);
  if (!type) return "Only JPG, PNG or WebP photos can be used.";
  if (!(await exists(kind, id))) return "That item no longer exists.";
  const url = await storeFile(kind, id, bytes, type);
  await savePicture(kind, id, {
    image_url: url,
    image_source: "upload",
    image_credit: credit.trim().slice(0, 120) || null,
    image_link: null,
    image_model: null,
    ...(alt.trim() ? { image_alt: alt.trim().slice(0, 300) } : {}),
  });
  return null;
}

/** Uses a library photo Asri picked. Returns a message when it is refused, else null. */
export async function setLibraryPhoto(kind: PictureKind, id: string, photo: PhotoOption, alt: string): Promise<string | null> {
  if (!isLibraryUrl(photo.url, photo.source)) return "That photo is not from a library HQ can use.";
  if (!(await exists(kind, id))) return "That item no longer exists.";
  const keys = imageKeys();
  if (photo.source === "unsplash" && photo.downloadLocation && keys.unsplash) {
    await pingUnsplashDownload(photo.downloadLocation, keys.unsplash);
  }
  await savePicture(kind, id, {
    image_url: photo.url,
    image_source: photo.source,
    image_credit: photo.credit.slice(0, 160),
    image_link: photo.link.startsWith("https://") ? photo.link : null,
    image_model: null,
    ...(alt.trim() ? { image_alt: alt.trim().slice(0, 300) } : {}),
  });
  return null;
}

export async function removePicture(kind: PictureKind, id: string): Promise<void> {
  await savePicture(kind, id, { image_url: null, image_source: null, image_credit: null, image_link: null, image_model: null });
}
