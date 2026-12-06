"use client";

import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import { Loader2, PenLine, Plus, RefreshCw } from "lucide-react";
import {
  draftGuideAction,
  newGuideAction,
  redraftGuideAction,
  saveGuideAction,
  type GuideState,
} from "@/app/apps/admin/(desk)/education/actions";
import { TOPICS, type EducationBody } from "@/lib/education/topics";
import { cn } from "@/lib/utils";

const START: GuideState = { error: null };

const field =
  "w-full rounded-lg border border-border bg-background px-3 py-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/20";

function Submit({ children, busy, quiet = false }: { children: React.ReactNode; busy: React.ReactNode; quiet?: boolean }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className={cn(
        "inline-flex w-fit shrink-0 items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-semibold transition-opacity disabled:opacity-70",
        quiet ? "border border-border bg-card text-foreground" : "bg-primary text-primary-foreground",
      )}
    >
      {pending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
      {pending ? busy : children}
    </button>
  );
}

function Message({ state }: { state: GuideState }) {
  if (state.error) {
    return (
      <p role="alert" className="text-sm text-down">
        {state.error}
      </p>
    );
  }
  return state.note ? (
    <p role="status" className="text-sm text-up">
      {state.note}
    </p>
  ) : null;
}

function TopicSelect({ value }: { value?: string }) {
  return (
    <select name="topic" defaultValue={value ?? TOPICS[0].slug} className={field}>
      {TOPICS.map((t) => (
        <option key={t.slug} value={t.slug}>
          {t.name}
        </option>
      ))}
    </select>
  );
}

/**
 * Starts a guide from Asri's rough points, or empty.
 *
 * Two buttons on one form rather than two forms: the title and topic are
 * the same either way, and a second form would mean typing them twice to
 * change his mind about the notes.
 */
export function NewGuide() {
  const [draftState, draft] = useActionState(draftGuideAction, START);
  const [emptyState, empty] = useActionState(newGuideAction, START);
  return (
    // One form, two buttons. The title and the topic are the same whichever
    // way the guide is started, and a second form would mean typing them
    // again to change his mind about the notes.
    <form action={draft} className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4">
      <div className="grid gap-3 sm:grid-cols-[1fr_14rem]">
        <label className="flex flex-col gap-1.5 text-sm font-medium">
          What is this guide called?
          <input name="title" maxLength={140} placeholder="What is a lot size?" className={field} />
        </label>
        <label className="flex flex-col gap-1.5 text-sm font-medium">
          Topic
          <TopicSelect />
        </label>
      </div>
      <label className="flex flex-col gap-1.5 text-sm font-medium">
        Your points
        <textarea
          name="notes"
          rows={6}
          maxLength={8000}
          placeholder="1 lot = 100,000 units. Mini = 10,000, micro = 1,000. Pip value changes with lot size, which is why the same stop loss costs different amounts."
          className={field}
        />
        <span className="text-xs font-normal text-muted-foreground">
          Rough is fine. These are the only facts the writer is given: it will
          not add anything you did not say, and thin notes make a short guide.
          They are kept with the guide, so you can have it written again
          without typing them twice. Never published.
        </span>
      </label>
      <div className="flex flex-wrap items-center gap-3">
        <Submit busy="Writing, about a minute">
          <PenLine className="size-4" aria-hidden /> Write it from my points
        </Submit>
        <StartEmpty action={empty} />
        <Message state={draftState} />
        <Message state={emptyState} />
      </div>
    </form>
  );
}

/**
 * The other way in: an empty guide he writes himself.
 *
 * Its own component so `useFormStatus` reports this button's submission
 * rather than the form's, which would spin both buttons at once.
 */
function StartEmpty({ action }: { action: (form: FormData) => void }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      formAction={action}
      disabled={pending}
      className="inline-flex w-fit shrink-0 items-center gap-2 rounded-lg border border-border bg-card px-3.5 py-2 text-sm font-semibold transition-opacity disabled:opacity-70"
    >
      <Plus className="size-4" aria-hidden /> Start it empty instead
    </button>
  );
}

/**
 * The guide itself.
 *
 * Three empty sections are offered past whatever is written, because a guide
 * is written here from nothing — the article form shows only the sections a
 * draft already has, which would leave a guide stuck at the length it was
 * created with. Empty slots save as nothing: a section needs both a heading
 * and text.
 */
export function GuideEditForm({
  id,
  title,
  slug,
  topic,
  sortOrder,
  body,
  imageAlt,
  notes,
}: {
  id: string;
  title: string;
  slug: string;
  topic: string;
  sortOrder: number;
  body: EducationBody;
  imageAlt: string;
  notes: string;
}) {
  const [state, action] = useActionState(saveGuideAction, START);
  const SPARE = 3;
  const MAX = 12;
  const slots = Math.min(body.sections.length + SPARE, MAX);

  return (
    <form action={action} className="flex flex-col gap-4 rounded-xl border border-border bg-card p-4 sm:p-5">
      <input type="hidden" name="id" value={id} />

      <label className="flex flex-col gap-1.5 text-sm font-medium">
        Title
        <input name="title" defaultValue={title} maxLength={140} className={field} />
      </label>

      <div className="grid gap-4 sm:grid-cols-[1fr_12rem_7rem]">
        <label className="flex flex-col gap-1.5 text-sm font-medium">
          Web address
          <input name="slug" defaultValue={slug} maxLength={90} className={cn(field, "font-mono text-xs")} />
          <span className="text-xs font-normal text-muted-foreground">sagaxventures.com/learn/{slug}</span>
        </label>
        <label className="flex flex-col gap-1.5 text-sm font-medium">
          Topic
          <TopicSelect value={topic} />
        </label>
        <label className="flex flex-col gap-1.5 text-sm font-medium">
          Position
          <input name="sort_order" type="number" min={0} max={999} defaultValue={sortOrder} className={field} />
          <span className="text-xs font-normal text-muted-foreground">0 reads first</span>
        </label>
      </div>

      <label className="flex flex-col gap-1.5 text-sm font-medium">
        Summary
        <textarea name="dek" defaultValue={body.dek} rows={2} maxLength={600} className={field} />
        <span className="text-xs font-normal text-muted-foreground">
          One line telling the reader what they will know by the end.
        </span>
      </label>

      {Array.from({ length: slots }, (_, i) => {
        const s = body.sections[i];
        return (
          <div key={i} className="flex flex-col gap-1.5">
            <input
              name={`heading_${i}`}
              defaultValue={s?.heading ?? ""}
              maxLength={120}
              placeholder={s ? undefined : "New section heading"}
              aria-label={`Section ${i + 1} heading`}
              className={cn(field, "font-semibold")}
            />
            <textarea
              name={`text_${i}`}
              defaultValue={s?.text ?? ""}
              rows={5}
              maxLength={4000}
              aria-label={`Section ${i + 1} text`}
              className={field}
            />
          </div>
        );
      })}

      <label className="flex flex-col gap-1.5 text-sm font-medium">
        Picture description (alt text)
        <input name="image_alt" defaultValue={imageAlt} maxLength={300} className={field} />
      </label>

      <label className="flex flex-col gap-1.5 text-sm font-medium">
        Your points
        <textarea name="notes" defaultValue={notes} rows={5} maxLength={8000} className={field} />
        <span className="text-xs font-normal text-muted-foreground">
          What the draft above was written from. Save a change here before
          having it written again. Never published.
        </span>
      </label>

      <div className="flex items-center gap-3">
        <Submit busy="Saving">Save changes</Submit>
        <Message state={state} />
      </div>
    </form>
  );
}

/**
 * Writes the guide again from the notes already on it.
 *
 * Its own form, separate from the editor, because it replaces the English
 * wholesale: putting it inside the edit form would make one button save a
 * careful edit and another throw it away, side by side.
 */
export function RedraftGuide({ id, hasNotes }: { id: string; hasNotes: boolean }) {
  const [state, action] = useActionState(redraftGuideAction, START);
  return (
    <form action={action} className="flex flex-col gap-2 rounded-xl border border-border bg-card px-4 py-3 text-sm">
      <input type="hidden" name="id" value={id} />
      <div className="flex flex-wrap items-center gap-3">
        <Submit busy="Writing, about a minute" quiet>
          <RefreshCw className="size-4" aria-hidden /> Write it again from my points
        </Submit>
        <span className="text-muted-foreground">
          {hasNotes
            ? "This replaces the English below. Anything you typed into it by hand is lost."
            : "There are no points on this guide yet. Add some below and save first."}
        </span>
      </div>
      <Message state={state} />
    </form>
  );
}
