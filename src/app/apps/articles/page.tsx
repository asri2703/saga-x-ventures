import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { ImageOff } from "lucide-react";
import { WriteFromStory } from "@/components/hq/article-forms";
import { SignInForm } from "@/components/hq/insight-forms";
import { PageHead, SectionHead } from "@/components/hq/page-head";
import { ago } from "@/components/hq/story-badges";
import { storyTitle } from "@/components/hq/story-card";
import { hqBase } from "@/lib/hq";
import { adminConfigured, isAdmin } from "@/lib/hq-admin";
import { listArticles, storiesWithArticles } from "@/lib/articles/store";
import { ARTICLE_CATEGORIES, categoryFor, type Article } from "@/lib/articles/types";
import { groupOf } from "@/lib/terminal/sections";
import { readFeed, type FeedItem } from "@/lib/terminal/store";

/**
 * Articles for Mastery Signal's members, in English. Pick a story from the
 * wire; Claude writes the article from it and HQ's data, an image model
 * draws its illustration, and it waits here as a draft until published.
 * Admin only: writing spends AI credit.
 */

export const dynamic = "force-dynamic";
export const maxDuration = 180;
export const metadata: Metadata = { title: "Articles" };

async function load() {
  const now = Date.now();
  try {
    const [stories, articles] = await Promise.all([
      readFeed({ since: new Date(now - 48 * 3_600_000), minImpact: "medium", limit: 24 }),
      listArticles({ limit: 60 }),
    ]);
    const written = await storiesWithArticles(stories.map((s) => s.id));
    return { ok: true as const, now, stories, articles, written };
  } catch (error) {
    console.error("articles: could not read", error);
    return { ok: false as const, now };
  }
}

function StoryRow({ story, done, base, now }: { story: FeedItem; done: boolean; base: string; now: number }) {
  return (
    <li className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center">
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <p className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
          {story.impact === "high" ? <span className="size-1.5 rounded-full bg-down" aria-label="High impact" /> : null}
          {groupOf(story.category)?.label ?? "Markets"} · {ago(story.last_update_at, now)} · goes to{" "}
          {ARTICLE_CATEGORIES[categoryFor(story.category)]}
        </p>
        <p className="line-clamp-2 text-[15px] leading-snug font-medium">{storyTitle(story)}</p>
      </div>
      {done ? (
        <Link href={`${base}/articles`} className="shrink-0 text-sm font-semibold text-up">
          Article written
        </Link>
      ) : (
        <WriteFromStory storyId={story.id} />
      )}
    </li>
  );
}

function ArticleRow({ item, base, now }: { item: Article; base: string; now: number }) {
  const published = item.status === "published";
  return (
    <li>
      <Link href={`${base}/articles/${item.id}`} className="group flex gap-4 py-4">
        <span className="relative aspect-[16/9] w-32 shrink-0 overflow-hidden rounded-lg bg-muted sm:w-40">
          {item.image_url ? (
            <Image src={item.image_url} alt="" fill sizes="160px" className="object-cover" />
          ) : (
            <ImageOff className="absolute inset-0 m-auto size-5 text-muted-foreground" aria-label="No picture yet" />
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
            {ARTICLE_CATEGORIES[item.category] ?? item.category} · {ago(item.created_at, now)}
          </span>
          <span className="line-clamp-2 font-news text-lg leading-snug font-semibold group-hover:underline">{item.title}</span>
          <span className="line-clamp-1 text-sm text-muted-foreground">{item.body.dek}</span>
        </span>
      </Link>
    </li>
  );
}

export default async function ArticlesPage() {
  const admin = await isAdmin();
  if (!admin) {
    return (
      <div className="mx-auto flex w-full min-w-0 max-w-4xl flex-col gap-8">
        <PageHead title="Articles" dek="For the HQ admin. Sign in to write and publish articles for Mastery Signal." />
        {adminConfigured() ? (
          <SignInForm />
        ) : (
          <p className="rounded-xl border border-border bg-card px-4 py-3 text-sm text-muted-foreground">
            Writing is off until HQ_ADMIN_KEY is set (at least 16 characters) in .env.local and on Vercel.
          </p>
        )}
      </div>
    );
  }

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
  const { now, stories, articles, written } = data;

  return (
    <div className="mx-auto flex w-full min-w-0 max-w-4xl flex-col gap-10">
      <PageHead
        title="Articles"
        dek="English articles for Mastery Signal. Pick a story; Claude writes the article from it and HQ's data, an image model draws an illustration, and it waits here as a draft until you publish."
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
        <SectionHead title="Write from a story" note="Medium and high impact, last 48 hours" />
        {stories.length === 0 ? (
          <p className="rounded-xl border border-border bg-card px-4 py-3 text-sm text-muted-foreground">
            Nothing above low impact in the last 48 hours.
          </p>
        ) : (
          <ol className="divide-y divide-border border-y border-border">
            {stories.map((story) => (
              <StoryRow key={story.id} story={story} done={written.has(story.id)} base={base} now={now} />
            ))}
          </ol>
        )}
      </section>
    </div>
  );
}
