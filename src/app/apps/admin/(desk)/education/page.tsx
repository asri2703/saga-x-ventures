import type { Metadata } from "next";
import Link from "next/link";
import { NewGuide } from "@/components/hq/education-forms";
import { PageHead, SectionHead } from "@/components/hq/page-head";
import { hqBase } from "@/lib/hq";
import { malayLabel } from "@/lib/i18n/status";
import { listGuides } from "@/lib/education/store";
import { byTopic } from "@/lib/education/topics";

/**
 * Education: free guides that teach one thing properly.
 *
 * Listed by topic and position, never by date — the order here is the order
 * a reader meets them on /learn, so the desk shows the same shape the reader
 * gets rather than a feed of what changed last.
 *
 * Drafts are listed alongside published guides, because a half-written guide
 * is the thing most likely to need finding again.
 */

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Education" };

async function load() {
  const now = Date.now();
  try {
    return { ok: true as const, now, guides: await listGuides({ limit: 200 }) };
  } catch (error) {
    console.error("education: could not read", error);
    return { ok: false as const, now, guides: [] };
  }
}

export default async function EducationPage() {
  const [base, data] = await Promise.all([hqBase(), load()]);
  const groups = byTopic(data.guides);
  const orphans = data.guides.filter((g) => !groups.some((grp) => grp.guides.includes(g)));

  return (
    <div className="flex w-full min-w-0 flex-col gap-6">
      <PageHead
        title="Education"
        dek="Guides that teach one thing properly and stay true. Free, public, and grouped by topic rather than by date. Nothing here is drafted for you."
      />

      <NewGuide />

      {!data.ok ? (
        <p className="text-sm text-muted-foreground">
          Could not read the guides just now. Reload in a moment.
        </p>
      ) : data.guides.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          No guides yet. Start one above — the first guide of the first topic
          is what a new reader is pointed at.
        </p>
      ) : (
        groups.map(({ topic, guides }) => (
          <section key={topic.slug} className="flex flex-col gap-3">
            <SectionHead title={topic.name} note={`${guides.length} guide${guides.length === 1 ? "" : "s"}`} />
            <ol className="divide-y divide-border">
              {guides.map((g, i) => (
                <li key={g.id}>
                  <Link
                    href={`${base}/admin/education/${g.id}`}
                    className="group flex flex-col gap-1 py-3"
                  >
                    <span className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                      <span
                        className={
                          g.status === "published"
                            ? "rounded bg-up-soft px-1.5 py-px font-semibold text-up"
                            : "rounded bg-warn-soft px-1.5 py-px font-semibold text-warn-foreground"
                        }
                      >
                        {g.status === "published" ? "Published" : "Draft"}
                      </span>
                      {i === 0 && topic.slug === groups[0].topic.slug ? (
                        <span className="rounded bg-highlight px-1.5 py-px font-semibold text-highlight-foreground">
                          Readers start here
                        </span>
                      ) : null}
                      Position {g.sort_order} · {malayLabel(g.ms_status)}
                    </span>
                    <span className="line-clamp-2 text-[15px] leading-snug font-medium group-hover:underline">
                      {g.title}
                    </span>
                  </Link>
                </li>
              ))}
            </ol>
          </section>
        ))
      )}

      {orphans.length > 0 ? (
        <section className="flex flex-col gap-3">
          <SectionHead title="Filed under a topic that no longer exists" />
          <p className="text-sm text-muted-foreground">
            These are hidden from readers until they are moved to a topic that
            is still listed. Nothing has been lost.
          </p>
          <ol className="divide-y divide-border">
            {orphans.map((g) => (
              <li key={g.id}>
                <Link href={`${base}/admin/education/${g.id}`} className="group flex flex-col gap-1 py-3">
                  <span className="text-xs text-muted-foreground">Topic &ldquo;{g.topic}&rdquo;</span>
                  <span className="text-[15px] leading-snug font-medium group-hover:underline">{g.title}</span>
                </Link>
              </li>
            ))}
          </ol>
        </section>
      ) : null}
    </div>
  );
}
