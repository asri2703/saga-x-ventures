"use client";

import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import { Loader2, Power } from "lucide-react";
import { autopublishAction, type ArticleState } from "@/app/apps/admin/(desk)/articles/actions";
import { cn } from "@/lib/utils";

/**
 * The auto-publish switch on the Articles desk. Big enough to flip from a
 * phone: one tap turns it on or off. The cap and the brands sit under it.
 */

const START: ArticleState = { error: null };

export type PanelRun = { ranAt: string; slot: string; outcome: string; reasons: string[] };
export type PanelSocial = { key: string; at: string; status: string; detail: string };

function Button({
  value,
  primary,
  children,
}: {
  value: "on" | "off";
  primary?: boolean;
  children: React.ReactNode;
}) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      name="enabled"
      value={value}
      disabled={pending}
      className={cn(
        "inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition-opacity disabled:opacity-70",
        primary ? "bg-primary text-primary-foreground" : "border border-border bg-card text-foreground",
      )}
    >
      {pending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : primary ? <Power className="size-4" aria-hidden /> : null}
      {children}
    </button>
  );
}

const when = (iso: string) =>
  new Date(iso).toLocaleString("en-GB", { timeZone: "Asia/Kuala_Lumpur", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

const SLOT: Record<string, string> = { morning: "8 AM", evening: "8 PM", data: "After data" };

const OUTCOME: Record<string, string> = {
  published: "Published",
  held: "Held as draft",
  skipped: "Skipped",
  failed: "Failed",
};

export function AutopublishPanel({
  enabled,
  ready,
  dailyCap,
  brands,
  chosen,
  runs,
  social = [],
}: {
  enabled: boolean;
  /** False until the database update for auto-publish is applied. */
  ready: boolean;
  dailyCap: number;
  brands: { id: string; name: string }[];
  chosen: string[];
  runs: PanelRun[];
  /** The latest posts to social through Buffer, with Buffer's own words. */
  social?: PanelSocial[];
}) {
  const [state, action] = useActionState(autopublishAction, START);
  const keep = enabled ? "on" : "off";
  return (
    <section
      aria-labelledby="autopublish-title"
      className="flex flex-col gap-4 rounded-xl border border-border bg-card p-4 sm:p-5"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 flex-col gap-1">
          <h2 id="autopublish-title" className="flex items-center gap-2 font-news text-xl font-semibold">
            Auto-publish
            <span
              className={cn(
                "rounded px-1.5 py-px font-sans text-xs font-semibold",
                enabled ? "bg-up-soft text-up" : "bg-muted text-muted-foreground",
              )}
            >
              {enabled ? "On" : "Off"}
            </span>
          </h2>
          <p className="max-w-xl text-sm text-muted-foreground">
            {enabled
              ? "Articles go out by themselves at 8 AM and 8 PM Malaysia time, plus one after NFP, CPI or FOMC, in English. Each is checked first; one that fails a check stays here as a draft."
              : "When on, articles go out by themselves at 8 AM and 8 PM Malaysia time, plus one after NFP, CPI or FOMC, each checked first. Off: the morning draft waits here, as now."}
          </p>
        </div>
      </div>

      {!ready ? (
        <p className="rounded-lg bg-warn-soft px-3 py-2 text-sm text-warn-foreground">
          The database update for auto-publish has not been applied yet, so the switch cannot be saved.
        </p>
      ) : null}

      <form action={action} className="flex flex-col gap-4">
        {brands.map((b) => (
          <input key={b.id} type="hidden" name="offered" value={b.id} />
        ))}
        <div className="flex flex-wrap gap-2">
          <Button value={enabled ? "off" : "on"} primary>
            {enabled ? "Turn off auto-publish" : "Turn on auto-publish"}
          </Button>
        </div>

        <details className="group text-sm">
          <summary className="cursor-pointer font-semibold text-link">Settings</summary>
          <div className="mt-3 flex flex-col gap-3">
            <label className="flex items-center gap-2">
              At most
              <select
                name="cap"
                defaultValue={String(dailyCap)}
                className="rounded-lg border border-border bg-background px-2 py-1.5"
              >
                <option value="1">1</option>
                <option value="2">2</option>
                <option value="3">3</option>
              </select>
              articles a day
            </label>
            <fieldset className="flex flex-col gap-1.5">
              <legend className="mb-1 text-muted-foreground">Send to (none ticked: every brand with Articles)</legend>
              {brands.length === 0 ? (
                <p className="text-muted-foreground">No brand has Articles in its plan.</p>
              ) : (
                brands.map((b) => (
                  <label key={b.id} className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      name="brands"
                      value={b.id}
                      defaultChecked={chosen.includes(b.id)}
                      className="size-4 accent-primary"
                    />
                    {b.name}
                  </label>
                ))
              )}
            </fieldset>
            <Button value={keep}>Save settings</Button>
          </div>
        </details>

        {state.error ? (
          <p role="alert" className="text-sm text-down">
            {state.error}
          </p>
        ) : state.note ? (
          <p role="status" className="text-sm text-up">
            {state.note}
          </p>
        ) : null}
      </form>

      {social.length > 0 ? (
        <div className="flex flex-col gap-1.5 text-sm">
          <h3 className="font-semibold">Social (Buffer)</h3>
          <ul className="flex flex-col gap-1">
            {social.map((p) => (
              <li key={p.key} className="min-w-0 break-words">
                <span className="text-muted-foreground">{when(p.at)}</span> ·{" "}
                <span className={cn("font-semibold", p.status === "failed" ? "text-down" : p.status === "posted" ? "text-up" : "")}>
                  {p.status === "posted" ? "Posted" : p.status === "failed" ? "Failed" : "Sending"}
                </span>
                {p.detail ? <span className="text-muted-foreground"> · {p.detail}</span> : null}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {runs.length > 0 ? (
        <div className="flex flex-col gap-1.5 text-sm">
          <h3 className="font-semibold">Last runs</h3>
          <ul className="flex flex-col gap-1">
            {runs.map((r) => (
              <li key={r.ranAt} className="min-w-0">
                <span className="text-muted-foreground">
                  {new Date(r.ranAt).toLocaleString("en-GB", {
                    timeZone: "Asia/Kuala_Lumpur",
                    day: "numeric",
                    month: "short",
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </span>{" "}
                · {SLOT[r.slot] ?? r.slot} · <span className="font-semibold">{OUTCOME[r.outcome] ?? r.outcome}</span>
                {r.reasons.length > 0 ? <span className="text-muted-foreground"> · {r.reasons.join(" ")}</span> : null}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  );
}
