import Link from "next/link";
import { ArrowRight, CalendarClock } from "lucide-react";
import { ago } from "./story-badges";
import { storyTitle } from "./story-card";
import { WriteFromStory } from "./article-forms";
import { stateOf, type Release, type Signal, type Trade, type Waiting } from "@/lib/admin/overview";
import type { FeedItem } from "@/lib/terminal/store";

/**
 * The blocks of the admin desk's first page.
 *
 * Every block is a short list, not a number: a count of three drafts sends
 * someone to another page to find out which three, and that trip was the
 * whole reason this page felt empty.
 */

const KL = "Asia/Kuala_Lumpur";

export function Card({
  title,
  count,
  children,
  action,
}: {
  title: string;
  count?: number;
  children: React.ReactNode;
  action?: React.ReactNode;
}) {
  return (
    <section className="flex min-w-0 flex-col rounded-xl border border-border bg-card">
      <header className="flex items-center gap-2 border-b border-border px-4 py-3">
        <h2 className="font-news text-lg">{title}</h2>
        {count !== undefined && count > 0 ? (
          <span className="rounded-full bg-foreground/5 px-2 py-0.5 text-xs font-medium tabular-nums text-muted-foreground">
            {count}
          </span>
        ) : null}
        {action ? <div className="ml-auto">{action}</div> : null}
      </header>
      {children}
    </section>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return <p className="px-4 py-5 text-sm text-muted-foreground">{children}</p>;
}

function More({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link href={href} className="inline-flex items-center gap-1 text-sm font-medium text-link hover:underline">
      {children} <ArrowRight className="size-3.5" aria-hidden />
    </Link>
  );
}

/** What has been written and is waiting on Asri, newest first. */
export function WaitingCard({ waiting, base, now }: { waiting: Waiting; base: string; now: number }) {
  const a = `${base}/admin`;
  const toCheck = waiting.malay.insights + waiting.malay.articles;
  const total = waiting.insights.length + waiting.articles.length;

  return (
    <Card title="Waiting for you" count={total} action={<More href={`${a}/insights`}>All drafts</More>}>
      {total === 0 ? (
        <Empty>Nothing is waiting. Every draft has been published or dropped.</Empty>
      ) : (
        <ul className="divide-y divide-border">
          {waiting.insights.map((item) => (
            <li key={item.id}>
              <Link href={`${a}/insights/${item.id}`} className="flex flex-col gap-1 px-4 py-3 hover:bg-foreground/[0.03]">
                <p className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                  <span className="font-medium text-foreground/70">Insight</span> · {item.topic} ·{" "}
                  {ago(item.createdAt, now)}
                  {item.direction === null ? (
                    <span className="rounded-full border border-highlight-border bg-highlight px-2 py-0.5 font-medium text-foreground">
                      Needs your call on gold
                    </span>
                  ) : null}
                  {item.prepared && item.direction !== null ? <span>written when the release landed</span> : null}
                </p>
                <p className="line-clamp-2 text-[15px] leading-snug font-medium">{item.title}</p>
              </Link>
            </li>
          ))}
          {waiting.articles.map((item) => (
            <li key={item.id}>
              <Link href={`${a}/articles/${item.id}`} className="flex flex-col gap-1 px-4 py-3 hover:bg-foreground/[0.03]">
                <p className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                  <span className="font-medium text-foreground/70">Article</span> · {ago(item.createdAt, now)}
                  {item.malay === "failed" ? <span className="text-down">Malay failed</span> : null}
                  {item.malay === "stale" ? <span className="text-down">Malay is behind the English</span> : null}
                </p>
                <p className="line-clamp-2 text-[15px] leading-snug font-medium">{item.title}</p>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {toCheck > 0 ? (
        <p className="border-t border-border px-4 py-3 text-sm text-muted-foreground">
          {toCheck} published {toCheck === 1 ? "piece needs" : "pieces need"} the Malay looked at —{" "}
          <Link href={`${a}/articles`} className="text-link hover:underline">
            check them
          </Link>
          .
        </p>
      ) : null}
    </Card>
  );
}

/**
 * The stories worth an article today: strongest first, and only the ones
 * nobody has written yet. Three, because the point is to make the choice
 * small, not to show the whole wire again.
 */
export function WriteTodayCard({ stories, base, now }: { stories: FeedItem[]; base: string; now: number }) {
  return (
    <Card title="Write today" action={<More href={`${base}/admin/articles`}>The whole wire</More>}>
      {stories.length === 0 ? (
        <Empty>Every strong story from the last day already has an article.</Empty>
      ) : (
        <ul className="divide-y divide-border">
          {stories.map((story) => (
            <li key={story.id} className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:gap-4">
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  {story.impact === "high" ? (
                    <span className="size-1.5 rounded-full bg-down" aria-label="High impact" />
                  ) : null}
                  {story.outlet || "Wire"} · {ago(story.last_update_at, now)}
                </p>
                <p className="line-clamp-2 text-[15px] leading-snug font-medium">{storyTitle(story)}</p>
              </div>
              <div className="shrink-0">
                <WriteFromStory storyId={story.id} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

/** The releases HQ will write about, in Malaysia time. */
export function NextCard({ releases }: { releases: Release[] }) {
  const when = (iso: string) =>
    new Date(iso).toLocaleString("en-GB", {
      timeZone: KL,
      weekday: "short",
      day: "numeric",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    });
  return (
    <Card title="Next up">
      {releases.length === 0 ? (
        <Empty>No release is on the calendar. Its dates may need extending.</Empty>
      ) : (
        <ul className="divide-y divide-border">
          {releases.map((release) => (
            <li key={`${release.name}-${release.at}`} className="flex items-center gap-3 px-4 py-3">
              <CalendarClock className="size-4 shrink-0 text-muted-foreground" aria-hidden />
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">{release.name}</p>
                <p className="text-xs text-muted-foreground">
                  {when(release.at)} MYT
                  {release.written ? " · a draft will be waiting" : null}
                </p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

const DOT = {
  ok: "bg-up",
  late: "bg-warn-foreground",
  silent: "bg-down",
} as const;

const SAID = {
  ok: "Running",
  late: "A run was missed",
  silent: "Nothing is coming in",
} as const;

/**
 * Whether the machines are running. It names the trouble rather than colouring
 * it: a red dot alone is a riddle at seven in the morning.
 */
export function MachinesCard({ signals, now }: { signals: Signal[]; now: Date }) {
  const states = signals.map((signal) => ({ signal, state: stateOf(signal, now) }));
  const trouble = states.filter((s) => s.state !== "ok").length;
  return (
    <Card title="Machines" count={trouble}>
      <ul className="divide-y divide-border">
        {states.map(({ signal, state }) => (
          <li key={signal.name} className="flex items-center gap-3 px-4 py-2.5">
            <span className={`size-2 shrink-0 rounded-full ${DOT[state]}`} aria-hidden />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">{signal.name}</p>
              <p className="truncate text-xs text-muted-foreground">{signal.what}</p>
            </div>
            <p className="shrink-0 text-right text-xs text-muted-foreground">
              {signal.at ? ago(signal.at, now.getTime()) : "never"}
              <span className="sr-only">. {SAID[state]}.</span>
              {state !== "ok" ? <span className="block text-down">{SAID[state]}</span> : null}
            </p>
          </li>
        ))}
      </ul>
    </Card>
  );
}

/** Money in and brands reading, both over the last seven days. */
export function TradeCard({ trade, base }: { trade: Trade; base: string }) {
  const ringgit = (sen: number) =>
    (sen / 100).toLocaleString("en-MY", { style: "currency", currency: "MYR", maximumFractionDigits: 0 });
  const { orders, readers } = trade;
  return (
    <Card title="Last seven days" action={<More href={`${base}/admin/usage`}>Usage</More>}>
      <div className="grid grid-cols-3 divide-x divide-border border-b border-border">
        {[
          { label: "Paid", value: String(orders.paid) },
          { label: "Registered", value: String(orders.registered) },
          { label: "Taken", value: ringgit(orders.takenSen) },
        ].map((cell) => (
          <div key={cell.label} className="flex flex-col gap-0.5 px-4 py-3">
            <span className="text-xs text-muted-foreground">{cell.label}</span>
            <span className="text-lg font-semibold tabular-nums">{cell.value}</span>
          </div>
        ))}
      </div>
      {orders.pending > 0 ? (
        <p className="border-b border-border px-4 py-2.5 text-xs text-muted-foreground">
          {orders.pending} {orders.pending === 1 ? "order" : "orders"} started and never paid.
        </p>
      ) : null}
      {readers.length === 0 ? (
        <Empty>No brand has called the API this week.</Empty>
      ) : (
        <ul className="divide-y divide-border">
          {readers.map((reader) => (
            <li key={reader.brand} className="flex items-center gap-3 px-4 py-2.5 text-sm">
              <span className="min-w-0 flex-1 truncate">{reader.brand}</span>
              <span className="shrink-0 tabular-nums text-muted-foreground">
                {reader.calls.toLocaleString("en-GB")} calls
              </span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
