const ENDPOINTS = [
  ["/api/v1/{en|ms}/me", "Which brand the key belongs to and what it may read"],
  ["/api/v1/{en|ms}/articles?limit=20&category=gold", "The articles this brand was sent, newest first"],
  ["/api/v1/{en|ms}/articles?since={iso}", "Only what changed, for a brand keeping its own copy"],
  ["/api/v1/{en|ms}/articles/{slug}", "One article"],
  ["/api/v1/{en|ms}/insights?limit=10&topic=nfp", "The insights this brand was sent, with their predictions"],
  ["/api/v1/{en|ms}/insights/{id}", "One insight"],
  ["/api/v1/{en|ms}/cot?weeks=8", "Smart money positioning (CFTC COT)"],
  ["/api/v1/{en|ms}/macro?series=cpi-yoy,nfp&points=12", "US economic data and next release times"],
  ["/api/v1/{en|ms}/feeds?hours=24&min=medium", "News briefs, with links to the outlets"],
] as const;

/** What to send a brand's developer: the endpoints and the rules. */
export function ApiGuide() {
  return (
    <div className="flex flex-col gap-4 rounded-xl border border-border bg-card p-4 text-sm sm:p-5">
      <p>
        Every call sends the brand&apos;s key in a header:{" "}
        <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-xs">Authorization: Bearer sgx_...</code>. Use{" "}
        <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-xs">en</code> or{" "}
        <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-xs">ms</code> in the path for English or Malay.
      </p>
      <ul className="flex flex-col divide-y divide-border">
        {ENDPOINTS.map(([path, what]) => (
          <li key={path} className="flex flex-col gap-0.5 py-2 sm:flex-row sm:gap-4">
            <code className="min-w-0 shrink-0 font-mono text-xs break-all sm:w-[26rem]">GET {path}</code>
            <span className="text-muted-foreground">{what}</span>
          </li>
        ))}
      </ul>
      <ul className="list-disc space-y-1 pl-5 text-muted-foreground">
        <li>Keys belong on the brand&apos;s server. Never in a website&apos;s code or an app, where anyone can read them.</li>
        <li>Every answer carries a risk disclaimer in the same language. The brand must show it with the content.</li>
        <li>Cache answers for a minute or more. Too many calls in a minute get a 429 answer.</li>
        <li>A brand whose access is off, ended or does not include a feed gets a 403 answer.</li>
        <li>
          Keeping your own copy: send <code className="rounded bg-muted px-1 py-0.5 font-mono text-xs">since</code> set
          to the <code className="rounded bg-muted px-1 py-0.5 font-mono text-xs">now</code> from your last answer. You
          get what changed in <code className="rounded bg-muted px-1 py-0.5 font-mono text-xs">items</code>, the ids to
          delete in <code className="rounded bg-muted px-1 py-0.5 font-mono text-xs">removed</code>, and a fresh{" "}
          <code className="rounded bg-muted px-1 py-0.5 font-mono text-xs">now</code> to keep. Honour{" "}
          <code className="rounded bg-muted px-1 py-0.5 font-mono text-xs">removed</code>: it is how a piece that was
          taken back leaves your site.
        </li>
      </ul>
    </div>
  );
}
