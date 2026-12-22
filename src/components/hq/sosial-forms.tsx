"use client";

import { useActionState, useState } from "react";
import { useFormStatus } from "react-dom";
import { Loader2 } from "lucide-react";
import {
  completeConnectionAction,
  connectAction,
  createProfileAction,
  postAction,
  type SocialState,
} from "@/app/apps/admin/(desk)/social/actions";
import {
  PLATFORM_NAMES,
  TIKTOK_PRIVACY,
  type Account,
  type ConnectionOption,
  type Platform,
} from "@/lib/social/sosial";
import { cn } from "@/lib/utils";

const field =
  "w-full rounded-lg border border-border bg-background px-3 py-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/20";

const START: SocialState = { error: null };

function Button({
  children,
  busy,
  quiet = false,
  name,
  value,
}: {
  children: React.ReactNode;
  busy: string;
  quiet?: boolean;
  name?: string;
  value?: string;
}) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      name={name}
      value={value}
      disabled={pending}
      className={cn(
        "inline-flex w-fit shrink-0 items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-semibold transition-opacity disabled:opacity-70",
        quiet ? "border border-border bg-card" : "bg-primary text-primary-foreground",
      )}
    >
      {pending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
      {pending ? busy : children}
    </button>
  );
}

function Message({ state }: { state: SocialState }) {
  const lines = state.lines?.length ? (
    <ul className="list-disc pl-5 text-sm text-muted-foreground">
      {state.lines.map((l, i) => (
        <li key={i}>{l}</li>
      ))}
    </ul>
  ) : null;
  if (state.error) {
    return (
      <div className="flex flex-col gap-1">
        <p role="alert" className="text-sm text-down">
          {state.error}
        </p>
        {lines}
      </div>
    );
  }
  return state.note ? (
    <div className="flex flex-col gap-1">
      <p role="status" className="text-sm text-up">
        {state.note}
      </p>
      {lines}
    </div>
  ) : null;
}

export function CreateProfileForm() {
  const [state, action] = useActionState(createProfileAction, START);
  return (
    <form action={action} className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4">
      <label className="flex flex-col gap-1.5 text-sm font-medium">
        Profile name
        <input name="name" required maxLength={80} defaultValue="Mastery Signal" className={field} />
      </label>
      <p className="text-xs text-muted-foreground">
        A profile groups the accounts of one brand. One is enough to start.
      </p>
      <Button busy="Creating…">Create profile</Button>
      <Message state={state} />
    </form>
  );
}

export function ConnectButtons({ profileId, platforms }: { profileId: string; platforms: Platform[] }) {
  const [state, action] = useActionState(connectAction, START);
  return (
    <div className="flex flex-col gap-3">
      <form action={action} className="flex flex-wrap gap-2">
        <input type="hidden" name="profile_id" value={profileId} />
        {platforms.map((p) => (
          <Button key={p} name="platform" value={p} quiet busy="Opening…">
            Connect {PLATFORM_NAMES[p]}
          </Button>
        ))}
      </form>
      <p className="text-xs text-muted-foreground">
        Each button opens the network&apos;s own sign-in page. You approve it there yourself, then come back here.
      </p>
      <Message state={state} />
    </div>
  );
}

export function CompleteConnectionForm({ connectionId, options }: { connectionId: string; options: ConnectionOption[] }) {
  const [state, action] = useActionState(completeConnectionAction, START);
  return (
    <form action={action} className="flex flex-col gap-3">
      <input type="hidden" name="connection_id" value={connectionId} />
      <ul className="flex flex-col divide-y divide-border rounded-lg border border-border">
        {options.map((o) => (
          <li key={o.id}>
            <label className="flex cursor-pointer items-center gap-3 px-3 py-2.5 text-sm">
              <input type="checkbox" name="option" value={o.id} className="size-4 accent-[var(--hq-ring)]" />
              <span className="min-w-0 flex-1 truncate">{o.name}</span>
            </label>
          </li>
        ))}
      </ul>
      <Button busy="Connecting…">Connect the ticked</Button>
      <Message state={state} />
    </form>
  );
}

export function PostForm({ accounts, nonce }: { accounts: Account[]; nonce: string }) {
  const [state, action] = useActionState(postAction, START);
  const [ticked, setTicked] = useState<Set<string>>(new Set());
  const tickedPlatforms = new Set(
    accounts.filter((a) => ticked.has(`${a.platform}:${a.id}`)).map((a) => a.platform),
  );
  const toggle = (value: string, on: boolean) =>
    setTicked((prev) => {
      const next = new Set(prev);
      if (on) next.add(value);
      else next.delete(value);
      return next;
    });

  return (
    <form action={action} className="flex flex-col gap-4 rounded-xl border border-border bg-card p-4">
      <input type="hidden" name="nonce" value={nonce} />

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 text-sm font-medium">Post to</legend>
        <div className="flex flex-wrap gap-x-5 gap-y-2">
          {accounts.map((a) => {
            const value = `${a.platform}:${a.id}`;
            return (
              <label key={value} className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  name="target"
                  value={value}
                  onChange={(e) => toggle(value, e.target.checked)}
                  className="size-4 accent-[var(--hq-ring)]"
                />
                <span className="min-w-0 truncate">
                  {PLATFORM_NAMES[a.platform as Platform] ?? a.platform} · {a.username ? `@${a.username}` : a.name}
                </span>
              </label>
            );
          })}
        </div>
      </fieldset>

      <label className="flex flex-col gap-1.5 text-sm font-medium">
        Text
        <textarea name="content" rows={6} maxLength={5000} className={field} />
        <span className="text-xs font-normal text-muted-foreground">
          Threads takes 500 characters, X 280. Keep the risk line on trading posts.
        </span>
      </label>

      <label className="flex flex-col gap-1.5 text-sm font-medium">
        Pictures or videos (optional)
        <textarea
          name="media"
          rows={2}
          placeholder="https://… one public address per line"
          className={field}
        />
        <span className="text-xs font-normal text-muted-foreground">
          Public https addresses. Addresses ending in .mp4, .mov or .webm are sent as video.
        </span>
      </label>

      {tickedPlatforms.has("instagram") ? (
        <label className="flex flex-col gap-1.5 text-sm font-medium sm:max-w-xs">
          Instagram as
          <select name="instagram_kind" defaultValue="feed" className={field}>
            <option value="feed">Feed post</option>
            <option value="reel">Reel</option>
            <option value="story">Story</option>
          </select>
        </label>
      ) : null}

      {tickedPlatforms.has("tiktok") ? (
        <fieldset className="flex flex-col gap-2 rounded-lg border border-border p-3">
          <legend className="px-1 text-sm font-medium">TikTok</legend>
          <label className="flex flex-col gap-1.5 text-sm sm:max-w-xs">
            Who can see it
            <select name="tiktok_privacy" defaultValue="" required className={field}>
              <option value="" disabled>
                Choose
              </option>
              {TIKTOK_PRIVACY.map((p) => (
                <option key={p} value={p}>
                  {p.replaceAll("_", " ").toLowerCase()}
                </option>
              ))}
            </select>
          </label>
          <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm">
            <label className="flex items-center gap-2">
              <input type="checkbox" name="tiktok_comment" defaultChecked className="size-4" /> Comments
            </label>
            <label className="flex items-center gap-2">
              <input type="checkbox" name="tiktok_duet" className="size-4" /> Duet
            </label>
            <label className="flex items-center gap-2">
              <input type="checkbox" name="tiktok_stitch" className="size-4" /> Stitch
            </label>
          </div>
          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" name="tiktok_preview" className="mt-0.5 size-4" />
            I have seen this post as it will appear.
          </label>
          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" name="tiktok_consent" className="mt-0.5 size-4" />
            I agree to publish it to my TikTok account.
          </label>
        </fieldset>
      ) : null}

      <label className="flex flex-col gap-1.5 text-sm font-medium sm:max-w-xs">
        Schedule for (Malaysia time)
        <input type="datetime-local" name="scheduled_for" className={field} />
      </label>

      <div className="flex flex-wrap gap-2">
        <Button name="intent" value="check" quiet busy="Checking…">
          Check (free)
        </Button>
        <Button name="intent" value="draft" quiet busy="Saving…">
          Save draft
        </Button>
        <Button name="intent" value="schedule" quiet busy="Scheduling…">
          Schedule
        </Button>
        <Button name="intent" value="now" busy="Publishing…">
          Publish now
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">
        Schedule and Publish spend Sosial credit (about US$0.01 a post) and go out under your accounts.
      </p>
      <Message state={state} />
    </form>
  );
}
