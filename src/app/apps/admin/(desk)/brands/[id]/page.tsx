import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { EditBrandForm, NewKeyForm } from "@/components/hq/brand-forms";
import { SectionHead } from "@/components/hq/page-head";
import { hqBase } from "@/lib/hq";
import { listKeys, readBrand, readUsage } from "@/lib/brands/store";
import { summariseUsage, windowStart } from "@/lib/brands/usage";
import { deleteBrandAction, revokeKeyAction } from "../actions";

/** One brand: its plan, its API keys and how much it has called. */

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Brand" };

const when = (iso: string | null) =>
  iso
    ? new Date(iso).toLocaleString("en-GB", {
        timeZone: "Asia/Kuala_Lumpur",
        day: "numeric",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
      })
    : "never";

export default async function BrandPage(
  props: PageProps<"/apps/admin/brands/[id]">,
) {
  const { id } = await props.params;
  const [base, brand] = await Promise.all([
    hqBase(),
    readBrand(id).catch(() => null),
  ]);
  if (!brand) notFound();
  const since = windowStart(14);
  const [keys, usage] = await Promise.all([
    listKeys(id),
    readUsage(since, id).catch(() => []),
  ]);
  const summary = summariseUsage(usage);

  return (
    <div className="mx-auto flex w-full min-w-0 max-w-3xl flex-col gap-8">
      <Link
        href={`${base}/admin/brands`}
        className="inline-flex w-fit items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" aria-hidden /> Brands
      </Link>
      <h1 className="font-news text-3xl font-semibold tracking-tight sm:text-4xl">
        {brand.name}
      </h1>

      <section className="flex flex-col gap-3">
        <SectionHead title="API keys" />
        {keys.length ? (
          <ul className="divide-y divide-border rounded-xl border border-border bg-card">
            {keys.map((k) => (
              <li
                key={k.id}
                className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3 text-sm"
              >
                <code className="font-mono text-xs">{k.prefix}…</code>
                <span className="min-w-0 flex-1 truncate text-muted-foreground">
                  {k.label ?? "No label"}
                </span>
                <span className="text-xs text-muted-foreground">
                  Last used {when(k.last_used_at)}
                </span>
                {k.revoked_at ? (
                  <span className="rounded bg-muted px-1.5 py-px text-xs font-semibold text-muted-foreground">
                    Revoked
                  </span>
                ) : (
                  <form action={revokeKeyAction}>
                    <input type="hidden" name="key_id" value={k.id} />
                    <input type="hidden" name="brand_id" value={brand.id} />
                    <button
                      type="submit"
                      className="text-xs font-medium text-down underline-offset-4 hover:underline"
                    >
                      Revoke
                    </button>
                  </form>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">
            No keys yet. Make one and send it to the brand.
          </p>
        )}
        <NewKeyForm brandId={brand.id} />
      </section>

      <section className="flex flex-col gap-3">
        <SectionHead
          title="Calls, last 14 days"
          note={`${summary.total.toLocaleString("en-GB")} in total`}
        />
        {summary.byEndpoint.length ? (
          <ul className="divide-y divide-border rounded-xl border border-border bg-card text-sm">
            {summary.byEndpoint.map((e) => (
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
        ) : (
          <p className="text-sm text-muted-foreground">No calls yet.</p>
        )}
      </section>

      <section className="flex flex-col gap-3">
        <SectionHead title="Plan and access" />
        <EditBrandForm brand={brand} />
        <details className="rounded-xl border border-border bg-card px-4 py-3 text-sm">
          <summary className="cursor-pointer font-medium text-down">
            Delete this brand
          </summary>
          <form
            action={deleteBrandAction}
            className="mt-3 flex flex-wrap items-center gap-3"
          >
            <input type="hidden" name="id" value={brand.id} />
            <span className="text-muted-foreground">
              Its keys stop working at once and its usage history goes too. To
              pause instead, untick Access on.
            </span>
            <button
              type="submit"
              className="rounded-lg bg-down px-3 py-1.5 font-semibold text-white"
            >
              Yes, delete it
            </button>
          </form>
        </details>
      </section>
    </div>
  );
}
