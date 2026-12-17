import { authorised } from "@/lib/record-feed";
import { listArticles } from "@/lib/articles/store";
import { ARTICLE_CATEGORIES, isArticleCategory } from "@/lib/articles/types";
import { pictureCaption } from "@/lib/pictures/rules";
import { autoPublishedAmong } from "@/lib/articles/autopublish";
import { AI_NOTE, AI_NOTE_AUTO } from "@/lib/brands/disclaimer";

/**
 * Published articles, for Mastery Signal's server to read and show its
 * members. Drafts never leave HQ.
 *
 *   GET /api/articles?limit=20&category=gold
 *   Authorization: Bearer $TERMINAL_FEED_KEY
 *
 * `limit` 1 to 100 (default 20), optional `category` (gold, currencies,
 * economy, central-banks, geopolitics, trade, energy), optional `slug` for
 * one article. Newest published first. Pictures are AI illustrations,
 * uploads or library photos; image_credit is the line to print under one
 * and image_link, when set, is where the credit should link.
 */

export const dynamic = "force-dynamic";

export async function GET(request: Request): Promise<Response> {
  const key = process.env.TERMINAL_FEED_KEY;
  if (!key) return Response.json({ error: "Article feed is not configured" }, { status: 503 });
  if (!authorised(request.headers.get("authorization"), key)) {
    return Response.json({ error: "Unauthorised" }, { status: 401 });
  }

  const url = new URL(request.url);
  const limit = Math.min(100, Math.max(1, Number.parseInt(url.searchParams.get("limit") ?? "", 10) || 20));
  const cat = url.searchParams.get("category") ?? "";
  const slug = url.searchParams.get("slug");
  if (cat && !isArticleCategory(cat)) return Response.json({ error: "Unknown category" }, { status: 400 });

  try {
    const rows = await listArticles({ publishedOnly: true, limit: slug ? 100 : limit, category: cat ? (cat as keyof typeof ARTICLE_CATEGORIES) : undefined });
    const shown = slug ? rows.filter((r) => r.slug === slug) : rows;
    const auto = await autoPublishedAmong(shown.map((r) => r.id));
    const items = shown.map((r) => ({
      id: r.id,
      slug: r.slug,
      category: r.category,
      category_label: ARTICLE_CATEGORIES[r.category] ?? r.category,
      title: r.title,
      dek: r.body.dek,
      sections: r.body.sections,
      image_url: r.image_url,
      image_alt: r.image_alt,
      image_credit: r.image_url ? pictureCaption(r.image_source ?? "ai", r.image_credit) : null,
      image_link: r.image_url ? r.image_link : null,
      published_at: r.published_at,
      updated_at: r.updated_at,
      auto_published: auto.has(r.id),
      ai_note: (auto.has(r.id) ? AI_NOTE_AUTO : AI_NOTE).en,
    }));
    if (slug && items.length === 0) return Response.json({ error: "Not found" }, { status: 404 });
    return Response.json({ items }, { headers: { "Cache-Control": "private, max-age=60" } });
  } catch (error) {
    console.error("articles feed: could not read", error);
    return Response.json({ error: "Could not read articles" }, { status: 500 });
  }
}
