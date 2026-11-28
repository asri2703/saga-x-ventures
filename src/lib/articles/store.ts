import { serviceClient } from "@/lib/supabase";
import type { Article, ArticleBody, ArticleCategory } from "./types";

const COLUMNS =
  "id, slug, category, title, body, image_url, image_prompt, image_alt, story_id, model, image_model, status, created_at, updated_at, published_at";
const BUCKET = "article-images";

export async function listArticles(opts: { publishedOnly?: boolean; limit?: number; category?: ArticleCategory } = {}) {
  let query = serviceClient()
    .from("articles")
    .select(COLUMNS)
    .order(opts.publishedOnly ? "published_at" : "created_at", { ascending: false });
  if (opts.publishedOnly) query = query.eq("status", "published");
  if (opts.category) query = query.eq("category", opts.category);
  const { data, error } = await query.limit(opts.limit ?? 50);
  if (error) throw error;
  return (data ?? []) as Article[];
}

export async function readArticle(id: string): Promise<Article | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const { data, error } = await serviceClient().from("articles").select(COLUMNS).eq("id", id).maybeSingle();
  if (error) throw error;
  return (data as Article | null) ?? null;
}

/** Story ids that already have an article, so the picker can mark them. */
export async function storiesWithArticles(ids: string[]): Promise<Set<string>> {
  if (ids.length === 0) return new Set();
  const { data, error } = await serviceClient().from("articles").select("story_id").in("story_id", ids);
  if (error) throw error;
  return new Set((data ?? []).map((r) => r.story_id as string));
}

export async function createArticle(row: {
  slug: string;
  category: ArticleCategory;
  title: string;
  body: ArticleBody;
  image_url: string | null;
  image_prompt: string;
  image_alt: string;
  story_id: string;
  model: string;
  image_model: string | null;
}): Promise<string> {
  const { data, error } = await serviceClient().from("articles").insert(row).select("id").single();
  if (error) throw error;
  return data.id as string;
}

export async function updateArticle(
  id: string,
  patch: Partial<Pick<Article, "title" | "body" | "category" | "image_url" | "image_prompt" | "image_alt" | "image_model">>,
): Promise<void> {
  const { error } = await serviceClient()
    .from("articles")
    .update({ ...patch, updated_at: new Date().toISOString() })
    .eq("id", id);
  if (error) throw error;
}

export async function setArticleStatus(id: string, status: Article["status"]): Promise<void> {
  const now = new Date().toISOString();
  const { error } = await serviceClient()
    .from("articles")
    .update({ status, updated_at: now, published_at: status === "published" ? now : null })
    .eq("id", id);
  if (error) throw error;
}

export async function deleteArticle(id: string): Promise<void> {
  const { error } = await serviceClient().from("articles").delete().eq("id", id);
  if (error) throw error;
}

/** Stores an illustration in the public bucket and returns its URL. */
export async function uploadImage(path: string, bytes: Uint8Array, contentType: string): Promise<string> {
  const storage = serviceClient().storage.from(BUCKET);
  const { error } = await storage.upload(path, bytes, { contentType, upsert: true, cacheControl: "31536000" });
  if (error) throw error;
  return storage.getPublicUrl(path).data.publicUrl;
}
