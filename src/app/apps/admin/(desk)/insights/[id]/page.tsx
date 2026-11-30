import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { CallForm, EditForm } from "@/components/hq/insight-forms";
import { MalayPanel } from "@/components/hq/malay-panel";
import { PictureFigure, PicturePanel } from "@/components/hq/picture-panel";
import { RiskNote } from "@/components/hq/risk-note";
import { TrendIcon } from "@/components/hq/trend-icon";
import { hqBase } from "@/lib/hq";
import { isAdmin } from "@/lib/hq-admin";
import { readInsight } from "@/lib/insights/store";
import { canPublish, LANGUAGES, topicBySlug } from "@/lib/insights/topics";
import { isPredictionHeading } from "@/lib/insights/write";
import { insightPicturePrompt, photoQuery } from "@/lib/pictures/rules";
import { deleteAction, publishAction } from "../actions";

/** One insight as members will read it, with edit, publish and delete when signed in. */

export const dynamic = "force-dynamic";
// Drawing a picture can take a while.
export const maxDuration = 180;

const CALL = { up: "Gold up", down: "Gold down", flat: "Gold sideways" } as const;

export async function generateMetadata(props: PageProps<"/apps/admin/insights/[id]">): Promise<Metadata> {
  const { id } = await props.params;
  if (!(await isAdmin())) return { title: "Insight" };
  const item = await readInsight(id).catch(() => null);
  return { title: item?.title ?? "Insight" };
}

function stamp(iso: string): string {
  return new Date(iso).toLocaleString("en-GB", {
    timeZone: "Asia/Kuala_Lumpur",
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default async function InsightPage(props: PageProps<"/apps/admin/insights/[id]">) {
  const { id } = await props.params;
  const [base, admin] = await Promise.all([hqBase(), isAdmin()]);
  if (!admin) redirect(`${base}/admin/login`);
  const item = await readInsight(id).catch(() => null);
  if (!item) notFound();
  const published = item.status === "published";
  const topicName = topicBySlug(item.topic)?.name ?? item.topic;
  const prediction = item.body.sections.find((s) => isPredictionHeading(s.heading));
  const rest = item.body.sections.filter((s) => s !== prediction);
  // Null means HQ prepared this when the release landed and stopped before
  // the prediction. There is no box to show yet, only the form that makes
  // one — and the picture is asked for as "flat", a scene that takes no side.
  const call = item.direction;

  return (
    <div className="mx-auto flex w-full min-w-0 max-w-3xl flex-col gap-6">
      <Link
        href={`${base}/admin/insights`}
        className="inline-flex w-fit items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" aria-hidden /> Insights
      </Link>

      {admin ? (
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
          {canPublish(item) ? (
            <form action={publishAction} className="ml-auto">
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
          ) : (
            <span className="ml-auto text-sm text-muted-foreground">Give the call below to publish this.</span>
          )}
        </div>
      ) : null}

      <article className="flex flex-col gap-5">
        <PictureFigure
          url={item.image_url}
          alt={item.image_alt}
          source={item.image_source}
          credit={item.image_credit}
          link={item.image_link}
        />
        <header className="flex flex-col gap-3 border-b border-border pb-5">
          <p className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            {call ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 font-semibold text-foreground">
                <TrendIcon trend={call} className="size-4" label={CALL[call]} />
                {CALL[call]}
              </span>
            ) : (
              <span className="rounded-full bg-highlight px-2 py-0.5 font-semibold text-highlight-foreground">
                Waiting for your call
              </span>
            )}
            {topicName} · {stamp(item.created_at)} MYT · {LANGUAGES[item.language]}
          </p>
          <h1 className="font-news text-3xl leading-tight font-semibold tracking-tight sm:text-4xl">{item.title}</h1>
          <p className="text-lg leading-relaxed text-muted-foreground">{item.body.summary}</p>
        </header>
        {rest.map((s, i) => (
          <section key={i} className="flex flex-col gap-1.5">
            <h2 className="font-news text-xl font-semibold">{s.heading}</h2>
            <p className="leading-relaxed whitespace-pre-line">{s.text}</p>
          </section>
        ))}
        {call ? (
          <aside
            aria-labelledby="market-prediction"
            className={
              call === "up"
                ? "flex flex-col gap-3 rounded-2xl border border-up/30 bg-up-soft p-5"
                : call === "down"
                  ? "flex flex-col gap-3 rounded-2xl border border-down/30 bg-down-soft p-5"
                  : "flex flex-col gap-3 rounded-2xl border border-border bg-muted p-5"
            }
          >
            <h2 id="market-prediction" className="font-news text-xl font-semibold">
              Market prediction
            </h2>
            <p
              className={
                call === "up"
                  ? "flex items-center gap-2 text-2xl font-semibold text-up"
                  : call === "down"
                    ? "flex items-center gap-2 text-2xl font-semibold text-down"
                    : "flex items-center gap-2 text-2xl font-semibold text-foreground"
              }
            >
              <TrendIcon trend={call} className="size-7" label={CALL[call]} />
              {CALL[call]}
            </p>
            {prediction ? <p className="leading-relaxed whitespace-pre-line">{prediction.text}</p> : null}
          </aside>
        ) : (
          <CallForm id={item.id} />
        )}
        <RiskNote lang="en" extra="Saga estimates are our own, not market consensus." />
      </article>

      {admin ? (
        <section className="flex flex-col gap-3">
          <h2 className="font-news text-xl font-semibold">Picture</h2>
          <PicturePanel
            kind="insight"
            id={item.id}
            prompt={item.image_prompt ?? insightPicturePrompt(topicName, call ?? "flat")}
            query={photoQuery(`gold ${topicName}`)}
            hasPicture={Boolean(item.image_url)}
          />
        </section>
      ) : null}

      {admin && item.language === "en" ? (
        <section className="flex flex-col gap-3">
          <h2 className="font-news text-xl font-semibold">Malay version</h2>
          <MalayPanel
            kind="insight"
            id={item.id}
            status={item.ms_status}
            title={item.title_ms}
            lead={item.body_ms?.summary ?? null}
            leadLabel="Ringkasan"
            sections={item.body_ms?.sections ?? null}
            alt={item.image_alt_ms}
          />
        </section>
      ) : null}

      {admin ? (
        <section className="flex flex-col gap-3">
          <h2 className="font-news text-xl font-semibold">Edit the English</h2>
          {item.notes ? (
            <p className="text-sm text-muted-foreground">
              Your notes when it was written: <span className="text-foreground">{item.notes}</span>
            </p>
          ) : null}
          <EditForm id={item.id} title={item.title} body={item.body} />
          <details className="rounded-xl border border-border bg-card px-4 py-3 text-sm">
            <summary className="cursor-pointer font-medium text-down">Delete this insight</summary>
            <form action={deleteAction} className="mt-3 flex flex-wrap items-center gap-3">
              <input type="hidden" name="id" value={item.id} />
              <span className="text-muted-foreground">This removes it for good.</span>
              <button type="submit" className="rounded-lg bg-down px-3 py-1.5 font-semibold text-white">
                Yes, delete it
              </button>
            </form>
          </details>
        </section>
      ) : null}
    </div>
  );
}
