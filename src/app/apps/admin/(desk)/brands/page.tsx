import type { Metadata } from "next";
import Link from "next/link";
import { NewBrandForm } from "@/components/hq/brand-forms";
import { PageHead, SectionHead } from "@/components/hq/page-head";
import { hqBase } from "@/lib/hq";
import { listBrands, listKeys } from "@/lib/brands/store";
import {
  brandAccess,
  FEATURE_NAMES,
  isFeature,
  malaysiaDay,
  type Brand,
} from "@/lib/brands/types";
import { ApiGuide } from "@/components/hq/api-guide";

/** Brands: Asri's clients and his own brands, each with its API keys and plan. */

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Brands" };

function state(b: Brand, now: Date): { label: string; tone: string } {
  const a = brandAccess(b, null, (b.languages[0] as "en" | "ms") ?? "en", now);
  if (a === "inactive")
    return { label: "Off", tone: "bg-muted text-muted-foreground" };
  if (a === "expired")
    return { label: "Ended", tone: "bg-down-soft text-down" };
  const soon =
    b.expires_on &&
    b.expires_on <= malaysiaDay(new Date(now.getTime() + 14 * 86_400_000));
  return soon
    ? {
        label: `Ends ${b.expires_on}`,
        tone: "bg-warn-soft text-warn-foreground",
      }
    : { label: "On", tone: "bg-up-soft text-up" };
}

export default async function BrandsPage() {
  const base = await hqBase();
  let brands: Brand[] = [];
  let keyCount = new Map<string, number>();
  let failed = false;
  try {
    const [b, keys] = await Promise.all([listBrands(), listKeys()]);
    brands = b;
    keyCount = keys
      .filter((k) => !k.revoked_at)
      .reduce(
        (m, k) => m.set(k.brand_id, (m.get(k.brand_id) ?? 0) + 1),
        new Map<string, number>(),
      );
  } catch (error) {
    console.error("brands: could not read", error);
    failed = true;
  }
  const now = new Date();

  return (
    <div className="mx-auto flex w-full min-w-0 max-w-5xl flex-col gap-10">
      <PageHead
        title="Brands"
        dek="Your clients and your own brands. Each reads your published content through the API with its own key, in the languages and feeds you allow."
      />

      <section className="flex flex-col gap-3">
        <SectionHead
          title="All brands"
          note={failed ? undefined : `${brands.length} in total`}
        />
        {failed ? (
          <p className="rounded-xl border border-border bg-card px-4 py-3 text-sm text-muted-foreground">
            Could not read brands. If this is new, the brands table may not
            exist yet.
          </p>
        ) : brands.length === 0 ? (
          <p className="rounded-xl border border-border bg-card px-4 py-3 text-sm text-muted-foreground">
            No brands yet. Add the first one below.
          </p>
        ) : (
          <ul className="divide-y divide-border border-y border-border">
            {brands.map((b) => {
              const s = state(b, now);
              return (
                <li key={b.id}>
                  <Link
                    href={`${base}/admin/brands/${b.id}`}
                    className="group flex flex-col gap-1 py-3.5 sm:flex-row sm:items-center sm:gap-4"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block font-medium group-hover:underline">
                        {b.name}
                      </span>
                      <span className="block truncate text-xs text-muted-foreground">
                        {b.languages.map((l) => l.toUpperCase()).join(" + ")} ·{" "}
                        {b.features
                          .filter(isFeature)
                          .map((f) => FEATURE_NAMES[f])
                          .join(", ")}
                      </span>
                    </span>
                    <span className="flex shrink-0 items-center gap-3 text-xs text-muted-foreground">
                      {keyCount.get(b.id) ?? 0} key
                      {(keyCount.get(b.id) ?? 0) === 1 ? "" : "s"}
                      <span
                        className={`rounded px-1.5 py-px font-semibold ${s.tone}`}
                      >
                        {s.label}
                      </span>
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className="flex flex-col gap-3">
        <SectionHead title="Add a brand" />
        <NewBrandForm />
      </section>

      <section className="flex flex-col gap-3">
        <SectionHead title="How brands call the API" />
        <ApiGuide />
      </section>
    </div>
  );
}
