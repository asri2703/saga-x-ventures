"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { hqBase } from "@/lib/hq";
import { requireAdmin } from "@/lib/hq-admin";
import { namesUs } from "@/lib/white-label";
import { markMalayStale } from "@/lib/i18n/content";
import { draftFromStory } from "@/lib/articles/pipeline";
import { deleteArticle, readArticle, setArticleStatus, updateArticle } from "@/lib/articles/store";
import { postArticleToSocial } from "@/lib/social/buffer";
import { forget, setSendings, split, withdrawEverywhere } from "@/lib/brands/publications";
import { isArticleCategory } from "@/lib/articles/types";
import { saveSettings } from "@/lib/articles/autopublish";

/**
 * Article actions. Each checks the admin cookie itself: a request can reach
 * a server action without going through the form that shows it.
 */

export type ArticleState = { error: string | null; note?: string | null };

const text = (form: FormData, name: string) => {
  const v = form.get(name);
  return typeof v === "string" ? v : "";
};

export async function draftAction(_prev: ArticleState, form: FormData): Promise<ArticleState> {
  await requireAdmin();
  const storyId = text(form, "story");
  if (!/^[0-9a-f-]{36}$/i.test(storyId)) return { error: "Pick a story." };
  let id: string;
  try {
    const result = await draftFromStory(storyId);
    if (!result.ok) return { error: result.error };
    id = result.id;
  } catch (error) {
    console.error("articles: could not write", error);
    return { error: "Could not write the article just now. Try again in a minute." };
  }
  revalidatePath("/apps/admin/articles");
  redirect(`${await hqBase()}/admin/articles/${id}`);
}

export async function saveArticleAction(_prev: ArticleState, form: FormData): Promise<ArticleState> {
  await requireAdmin();
  const id = text(form, "id");
  const title = text(form, "title").trim().slice(0, 140);
  const dek = text(form, "dek").trim().slice(0, 600);
  const category = text(form, "category");
  const imageAlt = text(form, "image_alt").trim().slice(0, 300);
  const caption = text(form, "social_caption").trim().slice(0, 500);
  const sections: { heading: string; text: string }[] = [];
  for (let i = 0; i < 12; i += 1) {
    const heading = text(form, `heading_${i}`).trim().slice(0, 80);
    const body = text(form, `text_${i}`).trim().slice(0, 2000);
    if (heading && body) sections.push({ heading, text: body });
  }
  if (!title || !dek || sections.length === 0) return { error: "Title, summary and at least one section are needed." };
  if (!isArticleCategory(category)) return { error: "Pick a category." };
  // Posted verbatim by every brand that was sent this, as its own words.
  if (caption && namesUs(caption)) return { error: "The caption names us or one of our brands. A brand posts it as its own, so it must name nobody." };
  try {
    await updateArticle(id, { title, category, body: { dek, sections }, social_caption: caption || null, ...(imageAlt ? { image_alt: imageAlt } : {}) });
    await markMalayStale("article", id);
  } catch (error) {
    console.error("articles: could not save", error);
    return { error: "Could not save. Try again." };
  }
  revalidatePath(`/apps/admin/articles/${id}`);
  return { error: null, note: "Saved" };
}

/**
 * Publishes an article and sends it to the ticked brands, or takes it back
 * from everywhere. Unpublishing withdraws it from every brand: a piece that
 * is no longer published must not stay on a client's site.
 */
export async function publishArticleAction(form: FormData): Promise<void> {
  await requireAdmin();
  const id = text(form, "id");
  const publishing = text(form, "status") === "published";
  await setArticleStatus(id, publishing ? "published" : "draft");
  if (publishing) {
    const { send, withdraw } = split(form.getAll("offered").map(String), form.getAll("brands").map(String));
    await setSendings("article", id, send, withdraw);
    // To social at the same moment. A channel already posted to is skipped,
    // so publishing again never posts twice.
    const article = await readArticle(id);
    if (article) {
      await postArticleToSocial({
        id,
        title: article.title,
        dek: article.body.dek,
        socialCaption: article.social_caption,
        imageUrl: article.image_url,
      });
    }
  } else {
    await withdrawEverywhere("article", id);
  }
  revalidatePath("/apps/admin/articles");
  revalidatePath(`/apps/admin/articles/${id}`);
}

export async function deleteArticleAction(form: FormData): Promise<void> {
  await requireAdmin();
  const id = text(form, "id");
  // The piece is going; its record of where it went goes with it.
  await forget("article", id);
  await deleteArticle(id);
  revalidatePath("/apps/admin/articles");
  redirect(`${await hqBase()}/admin/articles`);
}

/**
 * The auto-publish switch. One tap turns it on or off; the cap and the brands
 * are saved with it from the same form.
 */
export async function autopublishAction(_prev: ArticleState, form: FormData): Promise<ArticleState> {
  await requireAdmin();
  const enabled = text(form, "enabled") === "on";
  const cap = Number.parseInt(text(form, "cap"), 10);
  const offered = form.getAll("offered").map(String);
  const ticked = new Set(form.getAll("brands").map(String));
  // Only ids that were shown; a form can be posted by hand.
  const brandIds = offered.filter((id) => ticked.has(id) && /^[0-9a-f-]{36}$/i.test(id));
  try {
    await saveSettings({ enabled, dailyCap: Number.isFinite(cap) ? cap : 1, brandIds });
  } catch (error) {
    console.error("autopublish: could not save the switch", JSON.stringify(error));
    return { error: "Could not save. If this is the first time, the database update for auto-publish has not been applied yet." };
  }
  revalidatePath("/apps/admin/articles");
  return { error: null, note: enabled ? "Auto-publish is on." : "Auto-publish is off." };
}
