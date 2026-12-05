import type { Metadata } from "next";
import Link from "next/link";
import { FileText, KeyRound, NotebookPen } from "lucide-react";
import {
  MachinesCard,
  NextCard,
  TradeCard,
  WaitingCard,
  WriteTodayCard,
} from "@/components/hq/admin-overview";
import { PageHead } from "@/components/hq/page-head";
import { hqBase } from "@/lib/hq";
import {
  readHealth,
  readTrade,
  readWaiting,
  releases,
} from "@/lib/admin/overview";
import { storiesWithArticles } from "@/lib/articles/store";
import { readFeed, type FeedItem } from "@/lib/terminal/store";

/**
 * The admin desk's first page: what is waiting for Asri, what to write today,
 * what is coming, and whether the machines are running.
 *
 * It was six counts and three buttons. A count of three drafts does not say
 * which three, so every morning began with the same trip through four pages;
 * and nothing on it said the MT5 feed had been dead for days. Each block is
 * now a short list that can be read and acted on where it stands.
 */

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Admin",
  robots: { index: false, follow: false },
};

const IMPACT = { high: 3, medium: 2, low: 1 } as const;

/** The strongest stories of the last day that nobody has written yet. */
async function writeToday(now: Date): Promise<FeedItem[]> {
  try {
    const stories = await readFeed({
      since: new Date(now.getTime() - 24 * 3_600_000),
      minImpact: "medium",
      limit: 20,
    });
    if (stories.length === 0) return [];
    const written = await storiesWithArticles(stories.map((s) => s.id));
    return stories
      .filter((s) => !written.has(s.id))
      .sort((a, b) => {
        const byImpact =
          (IMPACT[b.impact as keyof typeof IMPACT] ?? 0) -
          (IMPACT[a.impact as keyof typeof IMPACT] ?? 0);
        if (byImpact !== 0) return byImpact;
        return (
          new Date(b.last_update_at).getTime() -
          new Date(a.last_update_at).getTime()
        );
      })
      .slice(0, 3);
  } catch (error) {
    console.error("admin overview: could not read the wire", error);
    return [];
  }
}

export default async function AdminPage() {
  const now = new Date();
  const [base, waiting, stories, signals, trade] = await Promise.all([
    hqBase(),
    readWaiting(),
    writeToday(now),
    readHealth(),
    readTrade(now),
  ]);
  const a = `${base}/admin`;

  return (
    <div className="mx-auto flex w-full min-w-0 max-w-6xl flex-col gap-6">
      <PageHead
        title="Admin"
        dek="Write, check the Malay, publish to every brand, and see who is reading."
      />

      <div className="flex flex-wrap gap-2">
        <Link
          href={`${a}/insights`}
          className="inline-flex items-center gap-2 rounded-lg bg-primary px-3.5 py-2 text-sm font-semibold text-primary-foreground"
        >
          <NotebookPen className="size-4" aria-hidden /> Write an insight
        </Link>
        <Link
          href={`${a}/articles`}
          className="inline-flex items-center gap-2 rounded-lg border border-border bg-card px-3.5 py-2 text-sm font-semibold"
        >
          <FileText className="size-4" aria-hidden /> Write an article
        </Link>
        <Link
          href={`${a}/brands`}
          className="inline-flex items-center gap-2 rounded-lg border border-border bg-card px-3.5 py-2 text-sm font-semibold"
        >
          <KeyRound className="size-4" aria-hidden /> Add a brand or key
        </Link>
      </div>

      {/* The work on the left, the state of things on the right: what needs a
          decision is read first and often, the rest is glanced at. */}
      <div className="grid min-w-0 gap-4 lg:grid-cols-[1.45fr_1fr]">
        <div className="flex min-w-0 flex-col gap-4">
          <WaitingCard waiting={waiting} base={base} now={now.getTime()} />
          <WriteTodayCard stories={stories} base={base} now={now.getTime()} />
        </div>
        <div className="flex min-w-0 flex-col gap-4">
          <NextCard releases={releases(now)} />
          <MachinesCard signals={signals} now={now} />
          <TradeCard trade={trade} base={base} />
        </div>
      </div>
    </div>
  );
}
