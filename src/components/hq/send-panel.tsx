import Link from "next/link";
import { listBrands } from "@/lib/brands/store";
import { eligible, sendingsFor, type Kind } from "@/lib/brands/publications";
import type { Feature } from "@/lib/brands/types";

/**
 * Publishing, as two decisions in one panel: the piece goes out, and it goes
 * out to these brands.
 *
 * Every licensed brand is ticked when the piece has not been published yet,
 * because sending to everybody is what used to happen and is still what Asri
 * usually wants; untick one to hold a piece back, or to keep it exclusive to
 * a single client. Once it is out, the same ticks say where it stands, and
 * saving withdraws it from anything unticked — a brand keeps its own copy, so
 * being told is the only way it learns to drop a piece.
 *
 * No JavaScript: tick-boxes in a form that posts to a server action.
 */

const stamp = (iso: string) =>
  new Date(iso).toLocaleDateString("en-GB", { timeZone: "Asia/Kuala_Lumpur", day: "numeric", month: "short" });

export async function SendPanel({
  kind,
  id,
  feature,
  published,
  action,
  base,
  blocked,
}: {
  kind: Kind;
  id: string;
  feature: Feature;
  published: boolean;
  action: (form: FormData) => Promise<void>;
  base: string;
  /** Why this piece cannot be published yet, if it cannot. */
  blocked?: string;
}) {
  const [brands, sendings] = await Promise.all([
    listBrands().catch(() => []),
    sendingsFor(kind, id).catch(() => []),
  ]);
  const open = eligible(brands, feature, new Date());
  const live = new Map(sendings.filter((s) => !s.removed_at).map((s) => [s.brand_id, s.sent_at]));
  const dropped = new Map(sendings.filter((s) => s.removed_at).map((s) => [s.brand_id, s.removed_at as string]));

  return (
    <form action={action} className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4">
      <input type="hidden" name="id" value={id} />

      <div className="flex flex-wrap items-center gap-2">
        <span
          className={
            published
              ? "rounded bg-up-soft px-2 py-0.5 text-xs font-semibold text-up"
              : "rounded bg-warn-soft px-2 py-0.5 text-xs font-semibold text-warn-foreground"
          }
        >
          {published ? `Published to ${live.size} ${live.size === 1 ? "brand" : "brands"}` : "Draft, with no brand"}
        </span>
        {blocked ? <span className="text-sm text-muted-foreground">{blocked}</span> : null}
      </div>

      {open.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          No brand is licensed for this feed yet.{" "}
          <Link href={`${base}/admin/brands`} className="text-link hover:underline">
            Add one
          </Link>
          .
        </p>
      ) : (
        <ul className="flex flex-col divide-y divide-border rounded-lg border border-border">
          {open.map((brand) => {
            const sentAt = live.get(brand.id);
            const goneAt = dropped.get(brand.id);
            return (
              <li key={brand.id}>
                <label className="flex cursor-pointer items-center gap-3 px-3 py-2.5 text-sm">
                  <input
                    type="checkbox"
                    name="brands"
                    value={brand.id}
                    defaultChecked={published ? Boolean(sentAt) : true}
                    className="size-4 accent-[var(--hq-ring)]"
                  />
                  <span className="min-w-0 flex-1 truncate font-medium">{brand.name}</span>
                  {sentAt ? (
                    <span className="shrink-0 text-xs text-muted-foreground">sent {stamp(sentAt)}</span>
                  ) : goneAt ? (
                    <span className="shrink-0 text-xs text-muted-foreground">withdrawn {stamp(goneAt)}</span>
                  ) : null}
                </label>
                {/* What was on the page when it was saved. A brand switched
                    off between loading and saving is never touched. */}
                <input type="hidden" name="offered" value={brand.id} />
              </li>
            );
          })}
        </ul>
      )}

      {blocked ? null : (
        <div className="flex flex-wrap gap-2">
          <button
            type="submit"
            name="status"
            value="published"
            className="rounded-lg bg-primary px-3.5 py-2 text-sm font-semibold text-primary-foreground"
          >
            {published ? "Save brands" : "Publish to the ticked brands"}
          </button>
          {published ? (
            <button
              type="submit"
              name="status"
              value="draft"
              className="rounded-lg border border-border px-3.5 py-2 text-sm font-semibold"
            >
              Unpublish everywhere
            </button>
          ) : null}
        </div>
      )}
    </form>
  );
}
