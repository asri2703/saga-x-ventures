import type { Metadata } from "next";
import Link from "next/link";
import { FileText, KeyRound, NotebookPen } from "lucide-react";
import { PageHead } from "@/components/hq/page-head";
import { hqBase } from "@/lib/hq";
import { readOverview } from "@/lib/admin/overview";

/** The admin desk's first page: what is waiting, what went out, who is reading. */

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Admin", robots: { index: false, follow: false } };

function Tile({ label, value, href, note }: { label: string; value: number | null; href: string; note?: string }) {
  return (
    <Link href={href} className="flex flex-col gap-1 rounded-xl border border-border bg-card p-4 transition-colors hover:border-ring">
      <span className="text-sm text-muted-foreground">{label}</span>
      <span className="text-3xl font-semibold tabular-nums">{value === null ? "–" : value.toLocaleString("en-GB")}</span>
      {note ? <span className="text-xs text-muted-foreground">{note}</span> : null}
    </Link>
  );
}

export default async function AdminPage() {
  const [base, o] = await Promise.all([hqBase(), readOverview(new Date())]);
  const a = `${base}/admin`;
  return (
    <div className="mx-auto flex w-full min-w-0 max-w-5xl flex-col gap-8">
      <PageHead title="Admin" dek="Write, check the Malay, publish to every brand, and see who is reading." />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        <Tile label="Insight drafts" value={o.insightDrafts} href={`${a}/insights`} />
        <Tile label="Article drafts" value={o.articleDrafts} href={`${a}/articles`} />
        <Tile label="Published this week" value={o.publishedWeek} href={`${a}/articles`} note="Articles and insights" />
        <Tile label="Malay to check" value={o.malayNeedsLook} href={`${a}/articles`} note="Failed, or English edited since" />
        <Tile label="Brands with access" value={o.brandsOn} href={`${a}/brands`} />
        <Tile label="API calls today" value={o.callsToday} href={`${a}/usage`} note="Malaysia time" />
      </div>

      <div className="flex flex-wrap gap-2">
        <Link href={`${a}/insights`} className="inline-flex items-center gap-2 rounded-lg bg-primary px-3.5 py-2 text-sm font-semibold text-primary-foreground">
          <NotebookPen className="size-4" aria-hidden /> Write an insight
        </Link>
        <Link href={`${a}/articles`} className="inline-flex items-center gap-2 rounded-lg border border-border bg-card px-3.5 py-2 text-sm font-semibold">
          <FileText className="size-4" aria-hidden /> Write an article
        </Link>
        <Link href={`${a}/brands`} className="inline-flex items-center gap-2 rounded-lg border border-border bg-card px-3.5 py-2 text-sm font-semibold">
          <KeyRound className="size-4" aria-hidden /> Add a brand or key
        </Link>
      </div>
    </div>
  );
}
