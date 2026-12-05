import type { Metadata } from "next";
import { PageHead, SectionHead } from "@/components/hq/page-head";
import { RSS_FEEDS } from "@/lib/terminal/sources";
import { readOutletStats, type OutletStats } from "@/lib/terminal/source-stats";

/**
 * Where the wire's headlines come from, and whether each source is still
 * filing. Only the headline, link, outlet and time are kept from any of
 * them; brands get our own briefs and a link back.
 */

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Sources" };

const ago = (iso: string | null, now: number) => {
  if (!iso) return "nothing this week";
  const h = Math.round((now - Date.parse(iso)) / 3_600_000);
  return h < 1
    ? "within the hour"
    : h < 48
      ? `${h}h ago`
      : `${Math.round(h / 24)} days ago`;
};

export default async function SourcesPage() {
  const now = new Date();
  let stats = new Map<string, OutletStats>();
  let failed = false;
  try {
    stats = await readOutletStats(now);
  } catch (error) {
    console.error("sources: could not read", error);
    failed = true;
  }
  const listed = new Set(RSS_FEEDS.map((f) => f.outlet));
  const outlets = [...new Map(RSS_FEEDS.map((f) => [f.outlet, f])).values()];
  const others = [...stats.values()]
    .filter((s) => !listed.has(s.outlet))
    .sort((a, b) => b.week - a.week);

  function Row({
    name,
    official,
    s,
  }: {
    name: string;
    official?: boolean;
    s?: OutletStats;
  }) {
    const quiet = !s || s.day === 0;
    return (
      <li className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-2.5 text-sm">
        <span className="min-w-0 flex-1 font-medium">
          {name}
          {official ? (
            <span className="ml-2 rounded bg-muted px-1.5 py-px text-xs font-semibold text-muted-foreground">
              Official
            </span>
          ) : null}
        </span>
        <span className="text-xs text-muted-foreground tabular-nums">
          {s?.day ?? 0} today · {s?.week ?? 0} this week · {s?.relevant ?? 0}{" "}
          kept
        </span>
        <span
          className={
            quiet
              ? "text-xs text-warn-foreground"
              : "text-xs text-muted-foreground"
          }
        >
          {ago(s?.last ?? null, now.getTime())}
        </span>
      </li>
    );
  }

  return (
    <div className="mx-auto flex w-full min-w-0 max-w-5xl flex-col gap-10">
      <PageHead
        title="Sources"
        dek="Every feed the wire reads, how much each filed and how much the screen kept. A feed quiet for days may have moved its address."
      />
      {failed ? (
        <p className="rounded-xl border border-border bg-card px-4 py-3 text-sm text-muted-foreground">
          Could not read the wire&apos;s counts just now.
        </p>
      ) : null}
      <section className="flex flex-col gap-3">
        <SectionHead title="RSS feeds" note={`${outlets.length} outlets`} />
        <ul className="divide-y divide-border rounded-xl border border-border bg-card">
          {outlets.map((f) => (
            <Row
              key={f.outlet}
              name={f.outlet}
              official={f.official}
              s={stats.get(f.outlet)}
            />
          ))}
        </ul>
      </section>
      <section className="flex flex-col gap-3">
        <SectionHead
          title="Searched sources"
          note="GDELT news search, and Finnhub when its key is set"
        />
        {others.length ? (
          <ul className="divide-y divide-border rounded-xl border border-border bg-card">
            {others.slice(0, 40).map((s) => (
              <Row key={s.outlet} name={s.outlet} s={s} />
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">
            Nothing from searched sources this week.
          </p>
        )}
      </section>
      <p className="text-xs text-muted-foreground">
        Only headlines, links, outlet names and times are kept. Brands receive
        our own briefs and a link to each outlet, never an outlet&apos;s own
        text.
      </p>
    </div>
  );
}
