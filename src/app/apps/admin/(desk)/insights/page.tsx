import type { Metadata } from "next";
import Link from "next/link";
import { PageHead, SectionHead } from "@/components/hq/page-head";
import { Composer } from "@/components/hq/insight-forms";
import { CircleDashed } from "lucide-react";
import { ago } from "@/components/hq/story-badges";
import { TrendIcon } from "@/components/hq/trend-icon";
import { hqBase } from "@/lib/hq";
import { malayLabel } from "@/lib/i18n/status";
import { listInsights } from "@/lib/insights/store";
import { TOPICS, topicBySlug, type Insight } from "@/lib/insights/topics";

/**
 * Insights: Asri picks a topic and the market prediction for gold; Claude
 * writes the piece from HQ's data in English, then Malay, as a draft; he
 * reads, edits and publishes it here, and brands read it through the API.
 */

export const dynamic = "force-dynamic";
export const maxDuration = 180;
export const metadata: Metadata = { title: "Insights" };

async function load(): Promise<
  { ok: true; items: Insight[]; now: number } | { ok: false; now: number }
> {
  const now = Date.now();
  try {
    return { ok: true, items: await listInsights({ limit: 60 }), now };
  } catch (error) {
    console.error("insights: could not read", error);
    return { ok: false, now };
  }
}

export default async function InsightsPage() {
  const [data, base] = await Promise.all([load(), hqBase()]);
  const { now } = data;

  return (
    <div className="mx-auto flex w-full min-w-0 max-w-4xl flex-col gap-8">
      <PageHead
        title="Insights"
        dek="Pick a topic and the market prediction for gold. Claude writes the insight from HQ's data in English and Malay as a draft; you read, edit and publish to every brand."
      />

      <section className="flex flex-col gap-3">
        <SectionHead title="Write an insight" />
        <Composer
          topics={TOPICS.map((t) => ({ slug: t.slug, name: t.name }))}
        />
      </section>

      <section className="flex flex-col gap-3">
        <SectionHead title="All insights" note="Newest first" />
        {!data.ok ? (
          <p className="rounded-xl border border-border bg-card px-4 py-3 text-sm text-muted-foreground">
            Could not read insights. If this is new, the insights table may not
            exist yet.
          </p>
        ) : data.items.length === 0 ? (
          <p className="rounded-xl border border-border bg-card px-4 py-3 text-sm text-muted-foreground">
            No insights yet. Write the first one above.
          </p>
        ) : (
          <ol className="divide-y divide-border border-y border-border">
            {data.items.map((item) => (
              <li key={item.id}>
                <Link
                  href={`${base}/admin/insights/${item.id}`}
                  className="group flex items-start gap-3 py-3.5"
                >
                  {item.direction ? (
                    <TrendIcon
                      trend={item.direction}
                      className="mt-0.5 size-5"
                      label={`gold ${item.direction}`}
                    />
                  ) : (
                    <CircleDashed
                      className="mt-0.5 size-5 text-highlight-foreground"
                      aria-label="waiting for your call"
                    />
                  )}
                  <span className="flex min-w-0 flex-1 flex-col gap-1">
                    <span className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                      <span
                        className={
                          item.status === "published"
                            ? "rounded bg-up-soft px-1.5 py-px font-semibold text-up"
                            : "rounded bg-warn-soft px-1.5 py-px font-semibold text-warn-foreground"
                        }
                      >
                        {item.status === "published" ? "Published" : "Draft"}
                      </span>
                      {item.direction ? null : (
                        <span className="rounded bg-highlight px-1.5 py-px font-semibold text-highlight-foreground">
                          Waiting for your call
                        </span>
                      )}
                      {topicBySlug(item.topic)?.name ?? item.topic} ·{" "}
                      {ago(item.created_at, now)}
                      {item.language === "en"
                        ? ` · ${malayLabel(item.ms_status)}`
                        : " · Malay only"}
                    </span>
                    <span className="line-clamp-2 text-[15px] leading-snug font-medium group-hover:underline">
                      {item.title}
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  );
}
