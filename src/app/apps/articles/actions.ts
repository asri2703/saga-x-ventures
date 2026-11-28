"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { hqBase } from "@/lib/hq";
import { requireAdmin } from "@/lib/hq-admin";
import { draftFromStory, redrawPicture } from "@/lib/articles/pipeline";
import { deleteArticle, setArticleStatus, updateArticle } from "@/lib/articles/store";
import { isArticleCategory } from "@/lib/articles/types";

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
  revalidatePath("/apps/articles");
  redirect(`${await hqBase()}/articles/${id}`);
}

export async function saveArticleAction(_prev: ArticleState, form: FormData): Promise<ArticleState> {
  await requireAdmin();
  const id = text(form, "id");
  const title = text(form, "title").trim().slice(0, 140);
  const dek = text(form, "dek").trim().slice(0, 600);
  const category = text(form, "category");
  const imageAlt = text(form, "image_alt").trim().slice(0, 300);
  const sections: { heading: string; text: string }[] = [];
  for (let i = 0; i < 12; i += 1) {
    const heading = text(form, `heading_${i}`).trim().slice(0, 80);
    const body = text(form, `text_${i}`).trim().slice(0, 2000);
    if (heading && body) sections.push({ heading, text: body });
  }
  if (!title || !dek || sections.length === 0) return { error: "Title, summary and at least one section are needed." };
  if (!isArticleCategory(category)) return { error: "Pick a category." };
  try {
    await updateArticle(id, { title, category, body: { dek, sections }, ...(imageAlt ? { image_alt: imageAlt } : {}) });
  } catch (error) {
    console.error("articles: could not save", error);
    return { error: "Could not save. Try again." };
  }
  revalidatePath(`/apps/articles/${id}`);
  return { error: null, note: "Saved" };
}

export async function redrawAction(_prev: ArticleState, form: FormData): Promise<ArticleState> {
  await requireAdmin();
  const id = text(form, "id");
  const prompt = text(form, "prompt").trim().slice(0, 1200);
  try {
    const problem = await redrawPicture(id, prompt);
    if (problem) return { error: problem };
  } catch (error) {
    console.error("articles: could not redraw", error);
    return { error: "Could not draw the picture just now. Try again." };
  }
  revalidatePath(`/apps/articles/${id}`);
  return { error: null, note: "New picture drawn" };
}

export async function publishArticleAction(form: FormData): Promise<void> {
  await requireAdmin();
  const id = text(form, "id");
  await setArticleStatus(id, text(form, "status") === "published" ? "published" : "draft");
  revalidatePath("/apps/articles");
  revalidatePath(`/apps/articles/${id}`);
}

export async function deleteArticleAction(form: FormData): Promise<void> {
  await requireAdmin();
  await deleteArticle(text(form, "id"));
  revalidatePath("/apps/articles");
  redirect(`${await hqBase()}/articles`);
}
