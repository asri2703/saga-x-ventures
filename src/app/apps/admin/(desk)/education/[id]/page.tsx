import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { GuideEditForm, RedraftGuide } from "@/components/hq/education-forms";
import { MalayPanel } from "@/components/hq/malay-panel";
import { PictureFigure, PicturePanel } from "@/components/hq/picture-panel";
import { SendPanel } from "@/components/hq/send-panel";
import { hqBase } from "@/lib/hq";
import { isAdmin } from "@/lib/hq-admin";
import { readGuide } from "@/lib/education/store";
import { topicBySlug } from "@/lib/education/topics";
import { photoQuery } from "@/lib/pictures/rules";
import { deleteGuideAction, publishGuideAction } from "../actions";

/**
 * One guide as a reader will meet it, with edit, picture, Malay, publish and
 * delete. Admin only.
 *
 * There is no risk note on a guide. The note under an article is there
 * because an article is about a market that moves; a guide explaining what a
 * lot size is makes no claim about anybody's money.
 */

export const dynamic = "force-dynamic";
export const maxDuration = 180;

export async function generateMetadata(
  props: PageProps<"/apps/admin/education/[id]">,
): Promise<Metadata> {
  if (!(await isAdmin())) return { title: "Guide" };
  const { id } = await props.params;
  const item = await readGuide(id).catch(() => null);
  return { title: item?.title ?? "Guide" };
}

export default async function GuidePage(props: PageProps<"/apps/admin/education/[id]">) {
  const { id } = await props.params;
  const [base, admin] = await Promise.all([hqBase(), isAdmin()]);
  if (!admin) redirect(`${base}/admin/login`);
  const item = await readGuide(id).catch(() => null);
  if (!item) notFound();

  const published = item.status === "published";
  const topic = topicBySlug(item.topic);
  // A guide saved before it has any text would publish an empty page, so the
  // Publish control says why it is held rather than failing at the tap.
  const blocked = !item.body.dek || item.body.sections.length === 0
    ? "Write the summary and at least one section before publishing."
    : !topic
      ? "This guide's topic is no longer listed. Move it to a topic readers can find."
      : undefined;

  return (
    <div className="mx-auto flex w-full min-w-0 max-w-3xl flex-col gap-6">
      <Link
        href={`${base}/admin/education`}
        className="inline-flex w-fit items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" aria-hidden /> Education
      </Link>

      <SendPanel
        kind="education"
        id={item.id}
        feature="education"
        published={published}
        action={publishGuideAction}
        base={base}
        blocked={blocked}
      />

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
            {topic?.name ?? item.topic}
            <span className="font-normal text-muted-foreground"> · position {item.sort_order}</span>
          </p>
          <h1 className="font-news text-3xl leading-tight font-semibold tracking-tight sm:text-4xl">
            {item.title}
          </h1>
          {item.body.dek ? (
            <p className="text-lg leading-relaxed text-muted-foreground">{item.body.dek}</p>
          ) : null}
        </header>
        {item.body.sections.map((s, i) => (
          <section key={i} className="flex flex-col gap-1.5">
            <h2 className="font-news text-xl font-semibold">{s.heading}</h2>
            <p className="leading-relaxed whitespace-pre-line">{s.text}</p>
          </section>
        ))}
      </article>

      <section className="flex flex-col gap-3">
        <h2 className="font-news text-xl font-semibold">Picture</h2>
        <PicturePanel
          kind="education"
          id={item.id}
          prompt={item.image_prompt ?? ""}
          query={photoQuery(item.title)}
          hasPicture={Boolean(item.image_url)}
        />
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="font-news text-xl font-semibold">Malay version</h2>
        <MalayPanel
          kind="education"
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
        <RedraftGuide id={item.id} hasNotes={Boolean(item.notes?.trim())} />
        <GuideEditForm
          id={item.id}
          title={item.title}
          slug={item.slug}
          topic={item.topic}
          sortOrder={item.sort_order}
          body={item.body}
          imageAlt={item.image_alt ?? ""}
          notes={item.notes ?? ""}
        />
        <details className="rounded-xl border border-border bg-card px-4 py-3 text-sm">
          <summary className="cursor-pointer font-medium text-down">Delete this guide</summary>
          <form action={deleteGuideAction} className="mt-3 flex flex-wrap items-center gap-3">
            <input type="hidden" name="id" value={item.id} />
            <input type="hidden" name="slug" value={item.slug} />
            <span className="text-muted-foreground">
              This removes it for good, from every brand too.
            </span>
            <button type="submit" className="rounded-lg bg-down px-3 py-1.5 font-semibold text-white">
              Yes, delete it
            </button>
          </form>
        </details>
      </section>
    </div>
  );
}
