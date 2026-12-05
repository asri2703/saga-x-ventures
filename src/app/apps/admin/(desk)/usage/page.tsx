import type { Metadata } from "next";
import Link from "next/link";
import { PageHead, SectionHead } from "@/components/hq/page-head";
import { hqBase } from "@/lib/hq";
import { listBrands, readUsage } from "@/lib/brands/store";
import { summariseUsage, windowStart } from "@/lib/brands/usage";

/** API calls across every brand: who calls, how much, and for what. */

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Usage" };

export default async function UsagePage() {
  const base = await hqBase();
  const since = windowStart(30);
  let failed = false;
  let rows: Awaited<ReturnType<typeof readUsage>> = [];
  let names = new Map<string, string>();
  try {
    const [r, brands] = await Promise.all([readUsage(since), listBrands()]);
    rows = r;
    names = new Map(brands.map((b) => [b.id, b.name]));
  } catch (error) {
    console.error("usage: could not read", error);
    failed = true;
  }
  const s = summariseUsage(rows);
  const max = Math.max(1, ...s.byDay.map((d) => d.calls));

  return (
    <div className="mx-auto flex w-full min-w-0 max-w-5xl flex-col gap-10">
      <PageHead
        title="Usage"
        dek={`API calls in the last 30 days: ${s.total.toLocaleString("en-GB")} in total.`}
      />
      {failed ? (
        <p className="rounded-xl border border-border bg-card px-4 py-3 text-sm text-muted-foreground">
          Could not read usage just now.
        </p>
      ) : null}

      <section className="flex flex-col gap-3">
        <SectionHead title="By brand" />
        {s.byBrand.length ? (
          <ul className="divide-y divide-border rounded-xl border border-border bg-card text-sm">
            {s.byBrand.map((b) => (
              <li
                key={b.brandId}
                className="flex items-center justify-between px-4 py-2.5"
              >
                <Link
                  href={`${base}/admin/brands/${b.brandId}`}
                  className="font-medium hover:underline"
                >
                  {names.get(b.brandId) ?? "Deleted brand"}
                </Link>
                <span className="tabular-nums">
                  {b.calls.toLocaleString("en-GB")}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">No calls yet.</p>
        )}
      </section>

      <section className="flex flex-col gap-3">
        <SectionHead title="By day" note="Malaysia time" />
        {s.byDay.length ? (
          <ul className="flex flex-col gap-1.5 text-sm">
            {s.byDay.map((d) => (
              <li
                key={d.day}
                className="grid grid-cols-[6.5rem_1fr_4rem] items-center gap-3"
              >
                <span className="text-muted-foreground tabular-nums">
                  {d.day}
                </span>
                <span className="h-2.5 rounded-full bg-muted">
                  <span
                    className="block h-full rounded-full bg-primary"
                    style={{ width: `${(d.calls / max) * 100}%` }}
                  />
                </span>
                <span className="text-right tabular-nums">
                  {d.calls.toLocaleString("en-GB")}
                </span>
              </li>
            ))}
          </ul>
        ) : null}
      </section>

      <section className="flex flex-col gap-3">
        <SectionHead title="By endpoint" />
        {s.byEndpoint.length ? (
          <ul className="divide-y divide-border rounded-xl border border-border bg-card text-sm">
            {s.byEndpoint.map((e) => (
              <li
                key={e.endpoint}
                className="flex items-center justify-between px-4 py-2"
              >
                <code className="font-mono text-xs">{e.endpoint}</code>
                <span className="tabular-nums">
                  {e.calls.toLocaleString("en-GB")}
                </span>
              </li>
            ))}
          </ul>
        ) : null}
      </section>
    </div>
  );
}
