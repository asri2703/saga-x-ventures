"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/hq-admin";
import { isPictureKind, type PictureKind } from "@/lib/pictures/rules";
import { drawPicture, removePicture, setLibraryPhoto, uploadPicture } from "@/lib/pictures/store";
import { imageKeys, isLibraryUrl, searchPhotos, type PhotoOption } from "@/lib/terminal/images";

/**
 * Picture actions shared by articles and insights. Each checks the admin
 * cookie itself: a request can reach a server action without the form.
 */

export type PictureState = { error: string | null; note?: string | null };

const text = (form: FormData, name: string) => {
  const v = form.get(name);
  return typeof v === "string" ? v : "";
};

function target(form: FormData): { kind: PictureKind; id: string } | null {
  const kind = text(form, "kind");
  const id = text(form, "id");
  if (!isPictureKind(kind) || !/^[0-9a-f-]{36}$/i.test(id)) return null;
  return { kind, id };
}

function refresh(kind: PictureKind, id: string) {
  const section = kind === "article" ? "articles" : "insights";
  revalidatePath(`/apps/admin/${section}`);
  revalidatePath(`/apps/admin/${section}/${id}`);
}

export async function drawPictureAction(_prev: PictureState, form: FormData): Promise<PictureState> {
  await requireAdmin();
  const t = target(form);
  if (!t) return { error: "Something is missing. Reload the page." };
  try {
    const problem = await drawPicture(t.kind, t.id, text(form, "prompt"));
    if (problem) return { error: problem };
  } catch (error) {
    console.error("pictures: draw action failed", error);
    return { error: "Could not draw the picture just now. Try again." };
  }
  refresh(t.kind, t.id);
  return { error: null, note: "New picture drawn" };
}

export async function uploadPictureAction(_prev: PictureState, form: FormData): Promise<PictureState> {
  await requireAdmin();
  const t = target(form);
  if (!t) return { error: "Something is missing. Reload the page." };
  const file = form.get("photo");
  if (!(file instanceof File)) return { error: "Choose a photo first." };
  try {
    const problem = await uploadPicture(t.kind, t.id, file, text(form, "credit"), text(form, "alt"));
    if (problem) return { error: problem };
  } catch (error) {
    console.error("pictures: upload failed", error);
    return { error: "Could not upload the photo just now. Try again." };
  }
  refresh(t.kind, t.id);
  return { error: null, note: "Photo uploaded" };
}

export type SearchState = { error: string | null; query: string; photos: PhotoOption[] };

export async function searchPhotosAction(_prev: SearchState, form: FormData): Promise<SearchState> {
  await requireAdmin();
  const query = text(form, "query").trim().slice(0, 100);
  if (!query) return { error: "Type what the photo should show.", query, photos: [] };
  try {
    const photos = await searchPhotos(query, imageKeys());
    return { error: photos.length ? null : "No photos found. Try other words.", query, photos };
  } catch (error) {
    console.error("pictures: search failed", error);
    return { error: "The photo libraries did not answer. Try again.", query, photos: [] };
  }
}

export async function pickPhotoAction(_prev: PictureState, form: FormData): Promise<PictureState> {
  await requireAdmin();
  const t = target(form);
  if (!t) return { error: "Something is missing. Reload the page." };
  const photo: PhotoOption = {
    url: text(form, "url"),
    thumb: text(form, "url"),
    credit: text(form, "credit"),
    link: text(form, "link"),
    source: text(form, "source") as PhotoOption["source"],
    downloadLocation: text(form, "download") || undefined,
  };
  if (!isLibraryUrl(photo.url, photo.source)) return { error: "That photo is not from a library HQ can use." };
  try {
    const problem = await setLibraryPhoto(t.kind, t.id, photo, text(form, "alt"));
    if (problem) return { error: problem };
  } catch (error) {
    console.error("pictures: use photo failed", error);
    return { error: "Could not use that photo just now. Try again." };
  }
  refresh(t.kind, t.id);
  return { error: null, note: "Photo set" };
}

export async function removePictureAction(form: FormData): Promise<void> {
  await requireAdmin();
  const t = target(form);
  if (!t) return;
  await removePicture(t.kind, t.id);
  refresh(t.kind, t.id);
}
