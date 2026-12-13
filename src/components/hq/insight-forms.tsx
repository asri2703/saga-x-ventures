"use client";

import { useActionState, useState } from "react";
import { useFormStatus } from "react-dom";
import { Loader2, Sparkles } from "lucide-react";
import { callAction, generateAction, saveAction, type ActionState } from "@/app/apps/admin/(desk)/insights/actions";
import type { InsightBody } from "@/lib/insights/topics";
import { cn } from "@/lib/utils";
import { TrendIcon } from "./trend-icon";

const START: ActionState = { error: null };

const field =
  "w-full rounded-lg border border-border bg-background px-3 py-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/20";

function Submit({ children, busy }: { children: React.ReactNode; busy: React.ReactNode }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className="inline-flex w-fit items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground transition-opacity disabled:opacity-70"
    >
      {pending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
      {pending ? busy : children}
    </button>
  );
}

function FormError({ state }: { state: ActionState }) {
  return state.error ? (
    <p role="alert" className="text-sm text-down">
      {state.error}
    </p>
  ) : null;
}

const CALLS = [
  { value: "up", label: "Up" },
  { value: "down", label: "Down" },
  { value: "flat", label: "Sideways" },
] as const;

export function Composer({ topics }: { topics: { slug: string; name: string }[] }) {
  const [state, action] = useActionState(generateAction, START);
  const [call, setCall] = useState<(typeof CALLS)[number]["value"]>("up");
  return (
    <form action={action} className="flex flex-col gap-4 rounded-xl border border-border bg-card p-4 sm:p-5">
      <label className="flex flex-col gap-1.5 text-sm font-medium">
        Topic
        <select name="topic" className={field} defaultValue={topics[0]?.slug}>
          {topics.map((t) => (
            <option key={t.slug} value={t.slug}>
              {t.name}
            </option>
          ))}
        </select>
      </label>

      <fieldset className="flex flex-col gap-1.5">
        <legend className="mb-1.5 text-sm font-medium">Market prediction for gold</legend>
        <input type="hidden" name="direction" value={call} />
        <div className="flex flex-wrap gap-2">
          {CALLS.map((c) => (
            <button
              key={c.value}
              type="button"
              aria-pressed={call === c.value}
              onClick={() => setCall(c.value)}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-sm font-semibold transition-colors",
                call === c.value ? "border-highlight-border bg-highlight text-highlight-foreground" : "border-border text-muted-foreground hover:text-foreground",
              )}
            >
              <TrendIcon trend={c.value} className="size-4" label={c.label} />
              {c.label}
            </button>
          ))}
        </div>
      </fieldset>

      <label className="flex flex-col gap-1.5 text-sm font-medium">
        Notes (optional)
        <textarea
          name="notes"
          rows={3}
          maxLength={1000}
          placeholder="Your reasoning, levels or anything to stress, e.g. buy dips 3620-3630, risk is a hot wage number."
          className={field}
        />
      </label>

      <div className="flex flex-col gap-2">
        <Submit busy="Writing in English and Malay, about a minute">
          <Sparkles className="size-4" aria-hidden /> Write the insight
        </Submit>
        <p className="text-xs text-muted-foreground">
          Claude Sonnet writes it in English from HQ&apos;s data, then makes the Malay version. Both wait as a draft until you
          press Publish.
        </p>
        <FormError state={state} />
      </div>
    </form>
  );
}

/**
 * The call on a draft HQ prepared when the release landed.
 *
 * The article is on the page above this; the direction is the one thing
 * missing, and it is the one thing no job may decide. Nothing is
 * pre-selected: a default here is a call made by the layout.
 */
export function CallForm({ id }: { id: string }) {
  const [state, action] = useActionState(callAction, START);
  const [call, setCall] = useState<(typeof CALLS)[number]["value"] | null>(null);
  return (
    <form action={action} className="flex flex-col gap-4 rounded-2xl border border-highlight-border bg-highlight p-5">
      <input type="hidden" name="id" value={id} />
      <div className="flex flex-col gap-1">
        <h2 className="font-news text-xl font-semibold text-highlight-foreground">Waiting for your call</h2>
        <p className="text-sm text-highlight-foreground/80">
          HQ wrote this from the data as the release landed, and stopped before the prediction. Read it, then give the
          direction for gold &mdash; only that section gets written.
        </p>
      </div>

      <fieldset className="flex flex-col gap-1.5">
        <legend className="mb-1.5 text-sm font-medium text-highlight-foreground">Market prediction for gold</legend>
        <input type="hidden" name="direction" value={call ?? ""} />
        <div className="flex flex-wrap gap-2">
          {CALLS.map((c) => (
            <button
              key={c.value}
              type="button"
              aria-pressed={call === c.value}
              onClick={() => setCall(c.value)}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-sm font-semibold transition-colors",
                call === c.value
                  ? "border-foreground bg-background text-foreground"
                  : "border-highlight-border text-highlight-foreground/70 hover:text-highlight-foreground",
              )}
            >
              <TrendIcon trend={c.value} className="size-4" label={c.label} />
              {c.label}
            </button>
          ))}
        </div>
      </fieldset>

      <label className="flex flex-col gap-1.5 text-sm font-medium text-highlight-foreground">
        Notes (optional)
        <textarea
          name="notes"
          rows={3}
          maxLength={1000}
          placeholder="Levels or anything to stress, e.g. buy dips 3620-3630, risk is a hot wage number."
          className={field}
        />
      </label>

      <div className="flex flex-col gap-2">
        <Submit busy="Writing the prediction">Give the call</Submit>
        <FormError state={state} />
      </div>
    </form>
  );
}

export function EditForm({ id, title, body, socialCaption }: { id: string; title: string; body: InsightBody; socialCaption: string }) {
  const [state, action] = useActionState(saveAction, START);
  return (
    <form action={action} className="flex flex-col gap-4 rounded-xl border border-border bg-card p-4 sm:p-5">
      <input type="hidden" name="id" value={id} />
      <label className="flex flex-col gap-1.5 text-sm font-medium">
        Title
        <input name="title" defaultValue={title} maxLength={140} className={field} />
      </label>
      <label className="flex flex-col gap-1.5 text-sm font-medium">
        Summary
        <textarea name="summary" defaultValue={body.summary} rows={3} maxLength={600} className={field} />
      </label>
      <label className="flex flex-col gap-1.5 text-sm font-medium">
        Social caption
        <textarea name="social_caption" defaultValue={socialCaption} rows={3} maxLength={500} className={field} placeholder="What a brand posts on social, in your words. Leave it blank and the brand builds one from the title and summary. Name nobody: every brand posts this as its own." />
      </label>
      {body.sections.map((s, i) => (
        <div key={i} className="flex flex-col gap-1.5">
          <input name={`heading_${i}`} defaultValue={s.heading} maxLength={80} aria-label={`Section ${i + 1} heading`} className={cn(field, "font-semibold")} />
          <textarea name={`text_${i}`} defaultValue={s.text} rows={5} maxLength={2000} aria-label={`Section ${i + 1} text`} className={field} />
        </div>
      ))}
      <Submit busy="Saving">Save changes</Submit>
      <FormError state={state} />
    </form>
  );
}
