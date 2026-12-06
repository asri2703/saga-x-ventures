"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { hqBase } from "@/lib/hq";
import { requireAdmin } from "@/lib/hq-admin";
import { markMalayStale } from "@/lib/i18n/content";
import { forget, setSendings, split, withdrawEverywhere } from "@/lib/brands/publications";
import { createGuide, deleteGuide, setGuideStatus, slugTaken, updateGuide } from "@/lib/education/store";
import { draftGuide, redraftGuide } from "@/lib/education/pipeline";
import { isTopic, slugify } from "@/lib/education/topics";

/**
 * Education actions. Each checks the admin cookie itself: a request can
 * reach a server action without going through the form that shows it.
 *
 * A guide can be started empty or drafted from Asri's own rough points. The
 * model never supplies the knowledge — it is given his notes and told to use
 * nothing else — because a guide carries his name and a model filling gaps
 * about risk or leverage would be inventing advice for people deciding what
 * to do with their money.
 */

export type GuideState = { error: string | null; note?: string | null };

const text = (form: FormData, name: string) => {
  const v = form.get(name);
  return typeof v === "string" ? v : "";
};

/** The published page revalidates here as well as the desk. */
function refreshPublic(slug?: string) {
  revalidatePath("/learn");
  if (slug) revalidatePath(`/learn/${slug}`);
}

export async function newGuideAction(_prev: GuideState, form: FormData): Promise<GuideState> {
  await requireAdmin();
  const title = text(form, "title").trim().slice(0, 140);
  const topic = text(form, "topic");
  if (!title) return { error: "Give the guide a title to start." };
  if (!isTopic(topic)) return { error: "Pick a topic." };

  const slug = slugify(title);
  // A title with nothing a URL can use — punctuation only, or another
  // script — yields no slug. Saying so beats saving a guide at a URL that
  // reads as nothing.
  if (!slug) return { error: "That title makes no usable web address. Add some words to it." };

  let id: string | null;
  try {
    id = await createGuide({
      slug,
      topic,
      title,
      body: { dek: "", sections: [{ heading: "", text: "" }] },
    });
  } catch (error) {
    console.error("education: could not create", error);
    return { error: "Could not start the guide. Try again." };
  }
  if (!id) return { error: "A guide already lives at that web address. Change the title a little." };

  revalidatePath("/apps/admin/education");
  redirect(`${await hqBase()}/admin/education/${id}`);
}

/**
 * Drafts a guide from Asri's rough points, then opens it.
 *
 * Slow on purpose: the model writes, a picture is drawn and the Malay is
 * made before he sees the page, so what he lands on is a whole draft rather
 * than a shell that fills in while he reads it.
 */
export async function draftGuideAction(_prev: GuideState, form: FormData): Promise<GuideState> {
  await requireAdmin();
  const title = text(form, "title").trim().slice(0, 140);
  const topic = text(form, "topic");
  const notes = text(form, "notes").trim().slice(0, 8000);
  if (!title) return { error: "Give the guide a title." };
  if (!isTopic(topic)) return { error: "Pick a topic." };
  // The notes are the only source of fact the model gets, so a thin note is
  // a thin guide. A line or two is not enough to write from.
  if (notes.length < 40) {
    return { error: "Write a few points first — the draft is made from your notes and nothing else." };
  }

  let result;
  try {
    result = await draftGuide({ title, topic, notes });
  } catch (error) {
    console.error("education: could not draft", error);
    return { error: "Could not write the guide just now. Try again in a minute." };
  }
  if (!result.ok) return { error: result.error };

  revalidatePath("/apps/admin/education");
  redirect(`${await hqBase()}/admin/education/${result.id}`);
}

/** Writes the guide again from the notes already on it. */
export async function redraftGuideAction(_prev: GuideState, form: FormData): Promise<GuideState> {
  await requireAdmin();
  const id = text(form, "id");
  let result;
  try {
    result = await redraftGuide(id);
  } catch (error) {
    console.error("education: could not redraft", error);
    return { error: "Could not rewrite the guide just now. Try again in a minute." };
  }
  if (!result.ok) return { error: result.error };
  revalidatePath(`/apps/admin/education/${id}`);
  return { error: null, note: "Written again from your notes. The English below is new; read it before publishing." };
}

export async function saveGuideAction(_prev: GuideState, form: FormData): Promise<GuideState> {
  await requireAdmin();
  const id = text(form, "id");
  const title = text(form, "title").trim().slice(0, 140);
  const dek = text(form, "dek").trim().slice(0, 600);
  const topic = text(form, "topic");
  const slug = slugify(text(form, "slug"));
  const sortOrder = Number.parseInt(text(form, "sort_order"), 10);
  const imageAlt = text(form, "image_alt").trim().slice(0, 300);
  const notes = text(form, "notes").trim().slice(0, 8000);

  const sections: { heading: string; text: string }[] = [];
  for (let i = 0; i < 12; i += 1) {
    const heading = text(form, `heading_${i}`).trim().slice(0, 120);
    const body = text(form, `text_${i}`).trim().slice(0, 4000);
    // Both or neither: a heading with no text under it would publish an
    // empty promise, and text with no heading has nowhere to sit.
    if (heading && body) sections.push({ heading, text: body });
  }

  if (!title || !dek || sections.length === 0) {
    return { error: "A title, a summary and at least one section with text in it are needed." };
  }
  if (!isTopic(topic)) return { error: "Pick a topic." };
  if (!slug) return { error: "The web address cannot be empty." };
  if (!Number.isFinite(sortOrder) || sortOrder < 0 || sortOrder > 999) {
    return { error: "Position must be a number from 0 to 999." };
  }

  try {
    // Checked before the write so the message names the real problem; the
    // unique index is still what finally decides.
    if (await slugTaken(slug, id)) {
      return { error: "Another guide already uses that web address." };
    }
    await updateGuide(id, {
      title,
      topic,
      slug,
      sort_order: sortOrder,
      body: { dek, sections },
      notes: notes || null,
      ...(imageAlt ? { image_alt: imageAlt } : {}),
    });
    // The English changed, so the Malay that was made from it no longer
    // matches. Marking it stale keeps it readable while saying so.
    await markMalayStale("education", id);
  } catch (error) {
    console.error("education: could not save", error);
    return { error: "Could not save. Try again." };
  }
  revalidatePath(`/apps/admin/education/${id}`);
  revalidatePath("/apps/admin/education");
  refreshPublic(slug);
  return { error: null, note: "Saved" };
}

/**
 * Publishes a guide and sends it to the ticked brands, or takes it back from
 * everywhere. Unpublishing withdraws it from every brand: a guide that is no
 * longer published must not stay on a client's site.
 */
export async function publishGuideAction(form: FormData): Promise<void> {
  await requireAdmin();
  const id = text(form, "id");
  const slug = text(form, "slug");
  const publishing = text(form, "status") === "published";
  await setGuideStatus(id, publishing ? "published" : "draft");
  if (publishing) {
    const { send, withdraw } = split(form.getAll("offered").map(String), form.getAll("brands").map(String));
    await setSendings("education", id, send, withdraw);
  } else {
    await withdrawEverywhere("education", id);
  }
  revalidatePath("/apps/admin/education");
  revalidatePath(`/apps/admin/education/${id}`);
  refreshPublic(slug);
}

export async function deleteGuideAction(form: FormData): Promise<void> {
  await requireAdmin();
  const id = text(form, "id");
  const slug = text(form, "slug");
  // The guide is going; its record of where it went goes with it.
  await forget("education", id);
  await deleteGuide(id);
  revalidatePath("/apps/admin/education");
  refreshPublic(slug);
  redirect(`${await hqBase()}/admin/education`);
}
