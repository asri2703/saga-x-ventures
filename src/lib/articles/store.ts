import { serviceClient } from "@/lib/supabase";
import type { Article, ArticleBody, ArticleCategory } from "./types";

const COLUMNS =
  "id, slug, category, title, body, image_url, image_prompt, image_alt, story_id, model, image_model, image_source, image_credit, image_link, title_ms, body_ms, image_alt_ms, ms_status, ms_updated_at, social_caption, status, created_at, updated_at, published_at";

export async function listArticles(
  opts: {
    publishedOnly?: boolean;
    limit?: number;
    category?: ArticleCategory;
    /** Only these, for a brand that may see only what it was sent. */
    ids?: string[];
    /** Only what changed since, for a brand syncing from a cursor. */
    updatedSince?: Date;
  } = {},
) {
  let query = serviceClient()
    .from("articles")
    .select(COLUMNS)
    .order(opts.publishedOnly ? "published_at" : "created_at", { ascending: false });
  if (opts.publishedOnly) query = query.eq("status", "published");
  if (opts.category) query = query.eq("category", opts.category);
  if (opts.ids) query = query.in("id", opts.ids);
  if (opts.updatedSince) query = query.gt("updated_at", opts.updatedSince.toISOString());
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
  patch: Partial<
    Pick<Article, "title" | "body" | "title_ms" | "body_ms" | "category" | "image_url" | "image_prompt" | "image_alt" | "image_model" | "social_caption">
  >,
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

/** Whether the morning job has already written the article for this day. */
export async function articlePreparedOn(day: string): Promise<boolean> {
  const { count, error } = await serviceClient()
    .from("articles")
    .select("id", { count: "exact", head: true })
    .eq("prepared_for", day);
  if (error) throw error;
  return (count ?? 0) > 0;
}

/**
 * Claims a day for a draft. False when the day is already taken: the unique
 * index is what decides, not a count read a moment earlier.
 */
export async function markPrepared(id: string, day: string): Promise<boolean> {
  const { error } = await serviceClient().from("articles").update({ prepared_for: day }).eq("id", id);
  if (!error) return true;
  if ((error as { code?: string }).code === "23505") return false;
  throw error;
}

export async function deleteArticle(id: string): Promise<void> {
  const { error } = await serviceClient().from("articles").delete().eq("id", id);
  if (error) throw error;
}

export async function readPublishedBySlug(slug: string): Promise<Article | null> {
  if (!/^[a-z0-9-]{1,90}$/.test(slug)) return null;
  const { data, error } = await serviceClient()
    .from("articles")
    .select(COLUMNS)
    .eq("slug", slug)
    .eq("status", "published")
    .maybeSingle();
  if (error) throw error;
  return (data as Article | null) ?? null;
}
