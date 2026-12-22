# Social posting through SosialAPI

HQ connects Asri's social accounts through [SosialAPI](https://api.sosial.app) (pay as you go) and posts or schedules to them from **Admin › Social** (`/admin/social` on apps.sagaxventures.com).

## Settings (Vercel, project saga-x-ventures, Production and Preview, as Secrets)

| Name | What it is |
|---|---|
| `SOSIAL_API_KEY` | The PAYG key from the Sosial console (`sos_payg_…`). Without it the page says Sosial is off and nothing is called. |
| `SOSIAL_POST_KEY` | Optional, 32+ characters. Lets a server call `/api/hq/sosial` with `Authorization: Bearer <key>`. |
| `SOSIAL_OFF=1` | Stops every call, whatever else is set. |

A changed variable reaches the site on the next deployment.

## How it works

1. **Profile.** One Sosial profile per brand (start with "Mastery Signal").
2. **Connect.** Each "Connect …" button asks Sosial for a hosted connect link and opens the network's own sign-in page; Asri approves it there. Sosial sends him back to `/admin/social`. If the network asks which page or account to connect (`awaiting_selection`), the page lists the choices to tick. Telegram shows a one-time code to send to Sosial's bot.
3. **Post.** One form: text, accounts to post to, media as public https addresses, and four buttons:
   - **Check (free)** calls `POST /v2/posts/validate`: no post, no charge, shows Sosial's problems and estimated cost.
   - **Save draft**, **Schedule** (Malaysia time, up to 90 days), **Publish now** call `POST /v2/posts`.
   - TikTok needs a privacy choice and Asri's own two ticks (saw the post, agrees to publish).

## Money and safety

- Each post costs about US$0.01 in Sosial's beta; reads cost a fraction of a cent (each visit to the page reads the wallet, profiles and accounts). Failed calls are free.
- Every write sends an `Idempotency-Key`. The post form's key comes from a nonce made when the page loads, so a double click or a resend is one post and one charge.
- Nothing retries. A lost connection is reported as "a post may still have gone out: look before sending again".
- The key is read on the server only and never printed; error messages are scrubbed of anything shaped like a key.

## API for scripts: `/api/hq/sosial`

- `GET`: whether the key is set, and each profile with its connected accounts.
- `POST` JSON: `content`, `targets: [{ platform, accountId }]`, optional `media: ["https://…"]`, then `publishNow: true`, or `scheduledFor: "<ISO time>"`, or neither for a draft; `tiktok: { privacy }` for TikTok; optional `idempotencyKey`.
- Callers: the HQ admin session, or `Bearer SOSIAL_POST_KEY`. Through the server key TikTok takes drafts only, because the publish consent has to be Asri's own.

## Not yet confirmed against the live API

Sosial's docs (22 Dec 2026) give request fields but few response examples. The readers in `src/lib/social/sosial.ts` accept the likely shapes, and the admin page shows each raw answer under "… as Sosial sent it", so a mismatch shows as an empty list beside the real answer. Check on the first live run:

- the list shapes of `/v2/profiles` and `/v2/accounts`, and the wallet field in `/v2/me`;
- the field holding the choices when a connection is `awaiting_selection`;
- the platform name for X (`twitter` is assumed);
- that `estimatedCostMicros` is in micro-US dollars.

Media upload from a file (`POST /v2/media`, presigned PUT) is not built yet: media goes in as public addresses.
