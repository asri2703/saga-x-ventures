"use client";

import { useActionState, useState } from "react";
import { useFormStatus } from "react-dom";
import { Loader2, Sparkles } from "lucide-react";
import { generateAction, saveAction, type ActionState } from "@/app/apps/admin/(desk)/insights/actions";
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

export function EditForm({ id, title, body }: { id: string; title: string; body: InsightBody }) {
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
