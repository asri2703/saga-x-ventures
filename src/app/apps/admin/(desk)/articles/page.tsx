import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { ImageOff } from "lucide-react";
import { WriteFromStory } from "@/components/hq/article-forms";
import { AutopublishPanel } from "@/components/hq/autopublish-panel";
import { readLog, readSettingsState } from "@/lib/articles/autopublish";
import { recentSocialPosts } from "@/lib/social/buffer";
import { listBrands } from "@/lib/brands/store";
import { eligible } from "@/lib/brands/publications";
import { PageHead, SectionHead } from "@/components/hq/page-head";
import { ago } from "@/components/hq/story-badges";
import { storyTitle } from "@/components/hq/story-card";
import { hqBase } from "@/lib/hq";
import { malayLabel } from "@/lib/i18n/status";
import { listArticles, storiesWithArticles } from "@/lib/articles/store";
import {
  ARTICLE_CATEGORIES,
  categoryFor,
  type Article,
} from "@/lib/articles/types";
import { groupOf } from "@/lib/terminal/sections";
import { readFeed, type FeedItem } from "@/lib/terminal/store";

/**
 * Articles for every brand, in English and Malay. Pick a story from the
 * wire; Claude writes the article from it, a picture is drawn, the Malay
 * version is made, and it waits here as a draft until published. Admin
 * only: writing spends AI credit.
 */

export const dynamic = "force-dynamic";
export const maxDuration = 180;
export const metadata: Metadata = { title: "Articles" };

async function load() {
  const now = Date.now();
  try {
    const [stories, articles] = await Promise.all([
      readFeed({
        since: new Date(now - 48 * 3_600_000),
        minImpact: "medium",
        limit: 24,
      }),
      listArticles({ limit: 60 }),
    ]);
    const [written, auto, runs, brands, social] = await Promise.all([
      storiesWithArticles(stories.map((s) => s.id)),
      readSettingsState(),
      readLog(6),
      listBrands(),
      recentSocialPosts(6),
    ]);
    const takers = eligible(brands, "articles", new Date(now)).map((b) => ({ id: b.id, name: b.name }));
    return { ok: true as const, now, stories, articles, written, auto, runs, takers, social };
  } catch (error) {
    console.error("articles: could not read", error);
    return { ok: false as const, now };
  }
}

function StoryRow({
  story,
  done,
  base,
  now,
}: {
  story: FeedItem;
  done: boolean;
  base: string;
  now: number;
}) {
  return (
    <li className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center">
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <p className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
          {story.impact === "high" ? (
            <span
              className="size-1.5 rounded-full bg-down"
              aria-label="High impact"
            />
          ) : null}
          {groupOf(story.category)?.label ?? "Markets"} ·{" "}
          {ago(story.last_update_at, now)} · goes to{" "}
          {ARTICLE_CATEGORIES[categoryFor(story.category)]}
        </p>
        <p className="line-clamp-2 text-[15px] leading-snug font-medium">
          {storyTitle(story)}
        </p>
      </div>
      {done ? (
        <Link
          href={`${base}/admin/articles`}
          className="shrink-0 text-sm font-semibold text-up"
        >
          Article written
        </Link>
      ) : (
        <WriteFromStory storyId={story.id} />
      )}
    </li>
  );
}

function ArticleRow({
  item,
  base,
  now,
}: {
  item: Article;
  base: string;
  now: number;
}) {
  const published = item.status === "published";
  return (
    <li>
      <Link
        href={`${base}/admin/articles/${item.id}`}
        className="group flex gap-4 py-4"
      >
        <span className="relative aspect-[16/9] w-32 shrink-0 overflow-hidden rounded-lg bg-muted sm:w-40">
          {item.image_url ? (
            <Image
              src={item.image_url}
              alt=""
              fill
              sizes="160px"
              className="object-cover"
            />
          ) : (
            <ImageOff
              className="absolute inset-0 m-auto size-5 text-muted-foreground"
              aria-label="No picture yet"
            />
          )}
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-1">
          <span className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
            <span
              className={
                published
                  ? "rounded bg-up-soft px-1.5 py-px font-semibold text-up"
                  : "rounded bg-warn-soft px-1.5 py-px font-semibold text-warn-foreground"
              }
            >
              {published ? "Published" : "Draft"}
            </span>
            {ARTICLE_CATEGORIES[item.category] ?? item.category} ·{" "}
            {ago(item.created_at, now)} · {malayLabel(item.ms_status)}
          </span>
          <span className="line-clamp-2 font-news text-lg leading-snug font-semibold group-hover:underline">
            {item.title}
          </span>
          <span className="line-clamp-1 text-sm text-muted-foreground">
            {item.body.dek}
          </span>
        </span>
      </Link>
    </li>
  );
}

export default async function ArticlesPage() {
  const [data, base] = await Promise.all([load(), hqBase()]);
  if (!data.ok) {
    return (
      <div className="mx-auto flex w-full max-w-4xl flex-col gap-6">
        <PageHead title="Articles" />
        <p className="rounded-xl border border-border bg-card px-4 py-3 text-sm text-muted-foreground">
          Could not read the wire or the articles. Try again in a minute.
        </p>
      </div>
    );
  }
  const { now, stories, articles, written, auto, runs, takers, social } = data;

  return (
    <div className="mx-auto flex w-full min-w-0 max-w-4xl flex-col gap-10">
      <PageHead
        title="Articles"
        dek="Pick a story; Claude writes the article in English and Malay, a picture is drawn, and it waits here as a draft. Publishing sends it to every brand with Articles."
      />

      <AutopublishPanel
        enabled={auto.settings.enabled}
        ready={auto.ready}
        dailyCap={auto.settings.dailyCap}
        brands={takers}
        chosen={auto.settings.brandIds}
        runs={runs.map((r) => ({ ranAt: r.ran_at, slot: r.slot, outcome: r.outcome, reasons: r.reasons }))}
        social={social.map((p) => ({ at: p.updated_at, status: p.status, detail: p.detail ?? "", key: `${p.content_id}-${p.channel_id}` }))}
      />

      <section className="flex flex-col gap-3">
        <SectionHead title="Your articles" note="Newest first" />
        {articles.length === 0 ? (
          <p className="rounded-xl border border-border bg-card px-4 py-3 text-sm text-muted-foreground">
            No articles yet. Pick a story below to write the first one.
          </p>
        ) : (
          <ol className="divide-y divide-border border-y border-border">
            {articles.map((item) => (
              <ArticleRow key={item.id} item={item} base={base} now={now} />
            ))}
          </ol>
        )}
      </section>

      <section className="flex flex-col gap-3">
        <SectionHead
          title="Write from a story"
          note="Medium and high impact, last 48 hours"
        />
        {stories.length === 0 ? (
          <p className="rounded-xl border border-border bg-card px-4 py-3 text-sm text-muted-foreground">
            Nothing above low impact in the last 48 hours.
          </p>
        ) : (
          <ol className="divide-y divide-border border-y border-border">
            {stories.map((story) => (
              <StoryRow
                key={story.id}
                story={story}
                done={written.has(story.id)}
                base={base}
                now={now}
              />
            ))}
          </ol>
        )}
      </section>
    </div>
  );
}
