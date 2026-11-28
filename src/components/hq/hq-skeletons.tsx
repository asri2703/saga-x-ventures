import { cn } from "@/lib/utils";

/**
 * Loading states for HQ's pages: shimmering blocks in the shape of each
 * page's real content, so nothing jumps when the data arrives. The shimmer
 * is a light band sweeping across (globals.css, .hq-bone); it stops for
 * readers who ask for less motion. Shown by each route's loading.tsx.
 */

export function Bone({ className }: { className?: string }) {
  return <div className={cn("hq-bone rounded-md", className)} aria-hidden />;
}

function Shell({ children, wide = false }: { children: React.ReactNode; wide?: boolean }) {
  return (
    <div
      className={cn("mx-auto flex w-full min-w-0 flex-col gap-8", wide ? "max-w-7xl" : "max-w-6xl")}
      role="status"
      aria-busy="true"
      aria-label="Loading"
    >
      {children}
      <span className="sr-only">Loading</span>
    </div>
  );
}

function Title() {
  return (
    <div className="flex flex-col gap-2 border-b border-border pb-4">
      <Bone className="h-8 w-48" />
      <Bone className="h-4 w-96 max-w-full" />
    </div>
  );
}

function Lines({ rows = 3 }: { rows?: number }) {
  return (
    <div className="flex flex-col gap-2">
      {Array.from({ length: rows }, (_, i) => (
        <Bone key={i} className={cn("h-3.5", i === rows - 1 ? "w-2/3" : "w-full")} />
      ))}
    </div>
  );
}

function HeadlineGridBones({ count = 9 }: { count?: number }) {
  return (
    <div className="grid gap-x-10 gap-y-6 sm:grid-cols-2 lg:grid-cols-3">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="flex flex-col gap-2">
          <Bone className="h-3 w-32" />
          <Lines rows={2} />
        </div>
      ))}
    </div>
  );
}

/** Overview: lead story and latest rail, three stories, the markets card. */
export function OverviewSkeleton() {
  return (
    <Shell wide>
      <div className="flex items-baseline justify-between border-b border-border pb-3">
        <Bone className="h-7 w-36" />
        <Bone className="hidden h-3 w-72 sm:block" />
      </div>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem] lg:gap-8">
        <div className="flex flex-col gap-4">
          <Bone className="aspect-[16/9] w-full rounded-2xl" />
          <Bone className="h-3 w-40" />
          <Bone className="h-9 w-11/12" />
          <Bone className="h-9 w-3/4" />
          <Lines rows={3} />
          <div className="grid gap-5 border-t border-border pt-5 sm:grid-cols-3">
            {Array.from({ length: 3 }, (_, i) => (
              <div key={i} className="flex flex-col gap-2">
                <Bone className="aspect-[16/9] w-full rounded-xl" />
                <Bone className="h-3 w-24" />
                <Lines rows={2} />
              </div>
            ))}
          </div>
        </div>
        <div className="flex flex-col gap-4 lg:border-l lg:border-border lg:pl-6">
          <Bone className="h-6 w-24" />
          {Array.from({ length: 8 }, (_, i) => (
            <div key={i} className="grid grid-cols-[3rem_1fr] gap-2">
              <Bone className="h-3 w-9" />
              <Lines rows={2} />
            </div>
          ))}
        </div>
      </div>
      <div className="grid overflow-hidden rounded-3xl border border-border bg-card lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <div className="flex flex-col gap-3 p-5">
          <div className="flex gap-2">
            {Array.from({ length: 5 }, (_, i) => (
              <Bone key={i} className="h-7 w-20 rounded-full" />
            ))}
          </div>
          <Bone className="h-64 w-full rounded-xl" />
        </div>
        <div className="flex flex-col gap-3 p-5">
          <Bone className="h-6 w-28" />
          {Array.from({ length: 4 }, (_, i) => (
            <Bone key={i} className="h-20 w-full rounded-xl" />
          ))}
        </div>
      </div>
    </Shell>
  );
}

/** Feeds: filters, the timed Latest list, then the story grid. */
export function FeedsSkeleton() {
  return (
    <Shell>
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-border pb-4">
        <div className="flex flex-col gap-2">
          <Bone className="h-8 w-32" />
          <Bone className="h-4 w-80 max-w-full" />
        </div>
        <div className="flex gap-2">
          <Bone className="h-10 w-40 rounded-full" />
          <Bone className="h-10 w-40 rounded-full" />
        </div>
      </div>
      <div className="flex flex-col divide-y divide-border border-y border-border">
        {Array.from({ length: 7 }, (_, i) => (
          <div key={i} className="grid grid-cols-[4rem_1fr] gap-3 py-3.5">
            <div className="flex flex-col gap-1.5">
              <Bone className="h-4 w-11" />
              <Bone className="h-3 w-9" />
            </div>
            <div className="flex flex-col gap-2">
              <Bone className="h-3 w-40" />
              <Bone className="h-4 w-11/12" />
            </div>
          </div>
        ))}
      </div>
      <HeadlineGridBones />
    </Shell>
  );
}

/** Economy: groups of series as table rows. */
export function EconomySkeleton() {
  return (
    <Shell>
      <Title />
      {Array.from({ length: 3 }, (_, g) => (
        <div key={g} className="flex flex-col gap-3">
          <Bone className="h-6 w-40" />
          <div className="overflow-hidden rounded-xl border border-border bg-card">
            {Array.from({ length: 4 }, (_, i) => (
              <div key={i} className="flex items-center gap-4 border-b border-border px-4 py-3.5 last:border-0">
                <Bone className="h-4 w-48" />
                <Bone className="ml-auto h-4 w-16" />
                <Bone className="hidden h-4 w-16 sm:block" />
                <Bone className="hidden h-4 w-20 sm:block" />
              </div>
            ))}
          </div>
        </div>
      ))}
    </Shell>
  );
}

/** Smart Money: release countdown, the gold card, the pairs list. */
export function SmartMoneySkeleton() {
  return (
    <Shell>
      <Title />
      <div className="grid gap-4 lg:grid-cols-3">
        {Array.from({ length: 3 }, (_, i) => (
          <div key={i} className="flex flex-col gap-3 rounded-xl border border-border bg-card p-5">
            <Bone className="h-4 w-32" />
            <Bone className="h-9 w-40" />
            <Bone className="h-3 w-full" />
            <Bone className="h-3 w-2/3" />
          </div>
        ))}
      </div>
      <div className="overflow-hidden rounded-xl border border-border bg-card">
        {Array.from({ length: 8 }, (_, i) => (
          <div key={i} className="flex items-center gap-4 border-b border-border px-4 py-3.5 last:border-0">
            <Bone className="h-4 w-20" />
            <Bone className="ml-auto h-4 w-20" />
            <Bone className="h-4 w-16" />
            <Bone className="size-4 rounded-full" />
          </div>
        ))}
      </div>
    </Shell>
  );
}

/** One story, series, market or insight: a title, a block, paragraphs. */
export function DetailSkeleton() {
  return (
    <Shell>
      <Bone className="h-4 w-24" />
      <div className="flex flex-col gap-3 border-b border-border pb-5">
        <Bone className="h-3 w-48" />
        <Bone className="h-10 w-11/12" />
        <Bone className="h-10 w-2/3" />
      </div>
      <Bone className="aspect-[16/9] w-full max-w-3xl rounded-2xl" />
      <div className="flex max-w-3xl flex-col gap-6">
        {Array.from({ length: 3 }, (_, i) => (
          <div key={i} className="flex flex-col gap-2.5">
            <Bone className="h-5 w-44" />
            <Lines rows={3} />
          </div>
        ))}
      </div>
    </Shell>
  );
}

/** Insights and Alerts: a form card, then a list. */
export function FormListSkeleton() {
  return (
    <Shell>
      <Title />
      <div className="flex flex-col gap-4 rounded-xl border border-border bg-card p-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <Bone className="h-10 w-full rounded-lg" />
          <Bone className="h-10 w-full rounded-lg" />
        </div>
        <Bone className="h-20 w-full rounded-lg" />
        <Bone className="h-10 w-40 rounded-lg" />
      </div>
      <div className="flex flex-col divide-y divide-border border-y border-border">
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className="flex gap-3 py-4">
            <Bone className="size-5 rounded-full" />
            <div className="flex flex-1 flex-col gap-2">
              <Bone className="h-3 w-40" />
              <Bone className="h-4 w-3/4" />
            </div>
          </div>
        ))}
      </div>
    </Shell>
  );
}
