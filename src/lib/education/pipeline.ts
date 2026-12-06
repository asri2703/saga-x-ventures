import { makeMalay } from "@/lib/i18n/content";
import { drawPicture } from "@/lib/pictures/store";
import { createGuide, readGuide, updateGuide } from "./store";
import { slugify, topicBySlug } from "./topics";
import { writeGuide } from "./write";

/**
 * From Asri's rough points to a draft guide with its picture and Malay
 * version.
 *
 * The English is saved first; the picture and the Malay follow side by side,
 * and if either fails the draft survives and says why, so he can retry from
 * the guide's own page. That order matters more here than for an article: a
 * guide is his own writing, and losing it because a picture could not be
 * drawn would mean retyping the notes.
 *
 * The notes are stored with the guide. Redrafting is the same call again,
 * so a first draft that reads badly costs one tap rather than the notes.
 */

export type DraftResult =
  | { ok: true; id: string; imageError: string | null }
  | { ok: false; error: string };

const NO_KEY = "ANTHROPIC_API_KEY is not set here, so the writer cannot run.";
const UNUSABLE =
  "The writer's answer could not be used. It may have drifted from your notes or made a claim we do not publish. Try again, or add more to the notes.";

export async function draftGuide(input: {
  title: string;
  topic: string;
  notes: string;
}): Promise<DraftResult> {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) return { ok: false, error: NO_KEY };
  const topic = topicBySlug(input.topic);
  if (!topic) return { ok: false, error: "Pick a topic." };

  const slug = slugify(input.title);
  if (!slug) return { ok: false, error: "That title makes no usable web address. Add some words to it." };

  const guide = await writeGuide({ title: input.title, topic, notes: input.notes }, apiKey);
  if (!guide) return { ok: false, error: UNUSABLE };

  // Asri's title wins over the model's. He typed it, and the slug is already
  // made from it — a model that reworded the title would leave the guide
  // living at an address that no longer matches its heading.
  const id = await createGuide({
    slug,
    topic: input.topic,
    title: input.title,
    body: guide.body,
    notes: input.notes,
    image_prompt: guide.imagePrompt,
    image_alt: guide.imageAlt,
  });
  if (!id) return { ok: false, error: "A guide already lives at that web address. Change the title a little." };

  const [imageError] = await Promise.all([
    drawPicture("education", id, guide.imagePrompt),
    makeMalay("education", id).catch((e) => console.error("education: Malay version failed", e)),
  ]);
  return { ok: true, id, imageError };
}

/**
 * Writes the guide again from the notes already on it.
 *
 * The picture is left alone: it was drawn for this subject and redrafting
 * the words rarely changes the subject. The Malay is remade, because it was
 * made from the English that has just been replaced.
 */
export async function redraftGuide(id: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) return { ok: false, error: NO_KEY };
  const existing = await readGuide(id);
  if (!existing) return { ok: false, error: "That guide no longer exists." };
  if (!existing.notes?.trim()) {
    return { ok: false, error: "There are no notes on this guide to write from. Add some and save first." };
  }
  const topic = topicBySlug(existing.topic);
  if (!topic) return { ok: false, error: "This guide's topic is no longer listed. Move it to a listed topic first." };

  const guide = await writeGuide({ title: existing.title, topic, notes: existing.notes }, apiKey);
  if (!guide) return { ok: false, error: UNUSABLE };

  await updateGuide(id, { body: guide.body });
  await makeMalay("education", id).catch((e) => console.error("education: Malay version failed", e));
  return { ok: true };
}
