"use client";

import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import { Loader2, Plus } from "lucide-react";
import { newGuideAction, saveGuideAction, type GuideState } from "@/app/apps/admin/(desk)/education/actions";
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

/** Starts an empty guide and opens it. Nothing is drafted for him. */
export function NewGuide() {
  const [state, action] = useActionState(newGuideAction, START);
  return (
    <form action={action} className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4">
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
      <div className="flex items-center gap-3">
        <Submit busy="Starting">
          <Plus className="size-4" aria-hidden /> Start a guide
        </Submit>
        <Message state={state} />
      </div>
    </form>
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
}: {
  id: string;
  title: string;
  slug: string;
  topic: string;
  sortOrder: number;
  body: EducationBody;
  imageAlt: string;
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

      <div className="flex items-center gap-3">
        <Submit busy="Saving">Save changes</Submit>
        <Message state={state} />
      </div>
    </form>
  );
}
