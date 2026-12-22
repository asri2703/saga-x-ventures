import type { Metadata } from "next";
import Link from "next/link";
import { cookies } from "next/headers";
import { PageHead, SectionHead } from "@/components/hq/page-head";
import {
  CompleteConnectionForm,
  ConnectButtons,
  CreateProfileForm,
  PostForm,
} from "@/components/hq/sosial-forms";
import { hqBase } from "@/lib/hq";
import { forgetConnectionAction } from "./actions";
import {
  CONNECTION_COOKIE,
  PLATFORM_NAMES,
  PLATFORMS,
  oneOf,
  readAccounts,
  readConnection,
  readProfiles,
  sosialCall,
  sosialConfig,
  validId,
  type Platform,
} from "@/lib/social/sosial";

/**
 * Social accounts through SosialAPI: connect them once, then post or schedule
 * to any of them from one form.
 *
 * Every visit reads Sosial (profiles, accounts, the wallet), which costs a
 * fraction of a cent per call. Writes happen only on a button press.
 */

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Social", robots: { index: false, follow: false } };

/** Sosial's /me answer is not documented: pick out what looks like the wallet. */
function wallet(body: unknown): string | null {
  const me = oneOf(body);
  const w = (me.wallet && typeof me.wallet === "object" ? me.wallet : me) as Record<string, unknown>;
  const micros = Number(w.balanceMicros ?? w.balance_micros);
  if (Number.isFinite(micros)) return `US$${(micros / 1_000_000).toFixed(2)}`;
  const plain = Number(w.balance ?? w.balanceUsd);
  return Number.isFinite(plain) ? `US$${plain.toFixed(2)}` : null;
}

function Raw({ label, data }: { label: string; data: unknown }) {
  return (
    <details className="text-xs text-muted-foreground">
      <summary className="cursor-pointer">{label}</summary>
      <pre className="mt-2 max-h-64 overflow-auto rounded-lg bg-muted p-3 whitespace-pre-wrap">
        {JSON.stringify(data, null, 2)?.slice(0, 4000)}
      </pre>
    </details>
  );
}

function Box({ children }: { children: React.ReactNode }) {
  return <p className="rounded-xl border border-border bg-card px-4 py-3 text-sm text-muted-foreground">{children}</p>;
}

export default async function SocialPage(props: PageProps<"/apps/admin/social">) {
  const [base, params] = await Promise.all([hqBase(), props.searchParams]);
  const wanted = typeof params.profile === "string" ? params.profile : null;
  const config = sosialConfig(process.env);

  if ("off" in config) {
    return (
      <div className="mx-auto flex w-full min-w-0 max-w-5xl flex-col gap-8">
        <PageHead title="Social" dek="Post and schedule to your social accounts through SosialAPI." />
        <Box>
          Sosial is off: {config.off} Add SOSIAL_API_KEY to the saga-x-ventures project in Vercel (Production and
          Preview, as a Secret), then redeploy.
        </Box>
      </div>
    );
  }

  const [me, profilesAnswer] = await Promise.all([
    sosialCall(config, "GET", "/me"),
    sosialCall(config, "GET", "/profiles"),
  ]);
  const profiles = profilesAnswer.ok ? readProfiles(profilesAnswer.data) : [];
  const profile = profiles.find((p) => p.id === wanted) ?? profiles[0] ?? null;

  const accountsAnswer = profile
    ? await sosialCall(config, "GET", `/accounts?profileId=${encodeURIComponent(profile.id)}`)
    : null;
  const accounts = accountsAnswer?.ok ? readAccounts(accountsAnswer.data) : [];

  const pendingId = (await cookies()).get(CONNECTION_COOKIE)?.value ?? "";
  const pendingAnswer = validId(pendingId) ? await sosialCall(config, "GET", `/connections/${pendingId}`) : null;
  const pending = pendingAnswer?.ok ? readConnection(pendingAnswer.data) : null;

  const balance = me.ok ? wallet(me.data) : null;
  const connected = new Set(accounts.map((a) => a.platform));
  const toConnect = PLATFORMS.filter((p) => !connected.has(p)) as Platform[];

  return (
    <div className="mx-auto flex w-full min-w-0 max-w-5xl flex-col gap-10">
      <PageHead
        title="Social"
        dek={
          me.ok
            ? `Connected to SosialAPI${balance ? `. Wallet: ${balance}` : ""}.`
            : `Sosial did not answer: ${me.reason}`
        }
      />

      <section className="flex flex-col gap-3">
        <SectionHead title="Profile" />
        {!profilesAnswer.ok ? (
          <Box>Could not read profiles: {profilesAnswer.reason}</Box>
        ) : profile ? (
          <div className="flex flex-wrap items-center gap-2 text-sm">
            {profiles.map((p) => (
              <Link
                key={p.id}
                href={`${base}/admin/social?profile=${encodeURIComponent(p.id)}`}
                className={
                  p.id === profile.id
                    ? "rounded-lg bg-primary px-3 py-1.5 font-semibold text-primary-foreground"
                    : "rounded-lg border border-border px-3 py-1.5"
                }
              >
                {p.name}
              </Link>
            ))}
          </div>
        ) : (
          <CreateProfileForm />
        )}
      </section>

      {profile ? (
        <section className="flex flex-col gap-3">
          <SectionHead title="Accounts" note={profile.name} />
          {accountsAnswer && !accountsAnswer.ok ? <Box>Could not load the accounts: {accountsAnswer.reason}</Box> : null}
          {accounts.length ? (
            <ul className="divide-y divide-border rounded-xl border border-border bg-card text-sm">
              {accounts.map((a) => (
                <li key={a.id} className="flex items-center justify-between gap-3 px-4 py-2.5">
                  <span className="min-w-0 truncate font-medium">
                    {PLATFORM_NAMES[a.platform as Platform] ?? a.platform} · {a.username ? `@${a.username}` : a.name}
                  </span>
                  {a.status ? <span className="shrink-0 text-xs text-muted-foreground">{a.status}</span> : null}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">No account connected yet.</p>
          )}

          {pending && pending.status !== "connected" ? (
            <div className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4">
              <p className="text-sm">
                Last connection: <span className="font-semibold">{pending.status.replaceAll("_", " ")}</span>
              </p>
              {pending.status === "awaiting_selection" && pending.options.length ? (
                <CompleteConnectionForm connectionId={pending.id} options={pending.options} />
              ) : null}
              <form action={forgetConnectionAction}>
                <button type="submit" className="text-sm text-link hover:underline">
                  Clear this
                </button>
              </form>
              {pendingAnswer ? <Raw label="What Sosial answered" data={pendingAnswer.ok ? pendingAnswer.data : pendingAnswer} /> : null}
            </div>
          ) : null}

          {toConnect.length ? <ConnectButtons profileId={profile.id} platforms={toConnect} /> : null}
          {accountsAnswer ? <Raw label="Accounts as Sosial sent them" data={accountsAnswer.ok ? accountsAnswer.data : accountsAnswer} /> : null}
        </section>
      ) : null}

      {accounts.length ? (
        <section className="flex flex-col gap-3">
          <SectionHead title="Post" note="Check first: it is free" />
          <PostForm accounts={accounts} nonce={crypto.randomUUID()} />
        </section>
      ) : null}

      {me.ok ? <Raw label="Account as Sosial sent it" data={me.data} /> : null}
    </div>
  );
}
