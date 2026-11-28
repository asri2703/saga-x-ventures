import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { ArticleEditForm } from "@/components/hq/article-forms";
import { MalayPanel } from "@/components/hq/malay-panel";
import { PictureFigure, PicturePanel } from "@/components/hq/picture-panel";
import { RiskNote } from "@/components/hq/risk-note";
import { hqBase } from "@/lib/hq";
import { isAdmin } from "@/lib/hq-admin";
import { readArticle } from "@/lib/articles/store";
import { ARTICLE_CATEGORIES } from "@/lib/articles/types";
import { photoQuery } from "@/lib/pictures/rules";
import { deleteArticleAction, publishArticleAction } from "../actions";

/** One article as members will read it, with edit, picture, publish and delete. Admin only. */

export const dynamic = "force-dynamic";
export const maxDuration = 180;

export async function generateMetadata(props: PageProps<"/apps/admin/articles/[id]">): Promise<Metadata> {
  if (!(await isAdmin())) return { title: "Article" };
  const { id } = await props.params;
  const item = await readArticle(id).catch(() => null);
  return { title: item?.title ?? "Article" };
}

const stamp = (iso: string) =>
  new Date(iso).toLocaleString("en-GB", {
    timeZone: "Asia/Kuala_Lumpur",
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

export default async function ArticlePage(props: PageProps<"/apps/admin/articles/[id]">) {
  const { id } = await props.params;
  const [base, admin] = await Promise.all([hqBase(), isAdmin()]);
  if (!admin) redirect(`${base}/admin/login`);
  const item = await readArticle(id).catch(() => null);
  if (!item) notFound();
  const published = item.status === "published";

  return (
    <div className="mx-auto flex w-full min-w-0 max-w-3xl flex-col gap-6">
      <Link href={`${base}/admin/articles`} className="inline-flex w-fit items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" aria-hidden /> Articles
      </Link>

      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-border bg-card px-4 py-3">
        <span
          className={
            published
              ? "rounded bg-up-soft px-2 py-0.5 text-xs font-semibold text-up"
              : "rounded bg-warn-soft px-2 py-0.5 text-xs font-semibold text-warn-foreground"
          }
        >
          {published ? `Published ${item.published_at ? stamp(item.published_at) : ""}` : "Draft, not sent to brands yet"}
        </span>
        <form action={publishArticleAction} className="ml-auto">
          <input type="hidden" name="id" value={item.id} />
          <input type="hidden" name="status" value={published ? "draft" : "published"} />
          <button
            type="submit"
            className={
              published
                ? "rounded-lg border border-border px-3 py-1.5 text-sm font-semibold"
                : "rounded-lg bg-primary px-3 py-1.5 text-sm font-semibold text-primary-foreground"
            }
          >
            {published ? "Unpublish" : "Publish to brands"}
          </button>
        </form>
      </div>

      <article className="flex flex-col gap-5">
        <PictureFigure
          url={item.image_url}
          alt={item.image_alt}
          source={item.image_source}
          credit={item.image_credit}
          link={item.image_link}
        />
        <header className="flex flex-col gap-3 border-b border-border pb-5">
          <p className="text-xs font-semibold text-link">
            {ARTICLE_CATEGORIES[item.category] ?? item.category}
            <span className="font-normal text-muted-foreground"> · {stamp(item.created_at)} MYT</span>
          </p>
          <h1 className="font-news text-3xl leading-tight font-semibold tracking-tight sm:text-4xl">{item.title}</h1>
          <p className="text-lg leading-relaxed text-muted-foreground">{item.body.dek}</p>
        </header>
        {item.body.sections.map((s, i) => (
          <section key={i} className="flex flex-col gap-1.5">
            <h2 className="font-news text-xl font-semibold">{s.heading}</h2>
            <p className="leading-relaxed whitespace-pre-line">{s.text}</p>
          </section>
        ))}
        <RiskNote lang="en" />
      </article>

      <section className="flex flex-col gap-3">
        <h2 className="font-news text-xl font-semibold">Picture</h2>
        <PicturePanel
          kind="article"
          id={item.id}
          prompt={item.image_prompt ?? ""}
          query={photoQuery(item.title)}
          hasPicture={Boolean(item.image_url)}
        />
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="font-news text-xl font-semibold">Malay version</h2>
        <MalayPanel
          kind="article"
          id={item.id}
          status={item.ms_status}
          title={item.title_ms}
          lead={item.body_ms?.dek ?? null}
          leadLabel="Ringkasan"
          sections={item.body_ms?.sections ?? null}
          alt={item.image_alt_ms}
        />
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="font-news text-xl font-semibold">Edit the English</h2>
        <ArticleEditForm id={item.id} title={item.title} category={item.category} body={item.body} imageAlt={item.image_alt ?? ""} />
        <details className="rounded-xl border border-border bg-card px-4 py-3 text-sm">
          <summary className="cursor-pointer font-medium text-down">Delete this article</summary>
          <form action={deleteArticleAction} className="mt-3 flex flex-wrap items-center gap-3">
            <input type="hidden" name="id" value={item.id} />
            <span className="text-muted-foreground">This removes it for good, from every brand too.</span>
            <button type="submit" className="rounded-lg bg-down px-3 py-1.5 font-semibold text-white">
              Yes, delete it
            </button>
          </form>
        </details>
      </section>
    </div>
  );
}
