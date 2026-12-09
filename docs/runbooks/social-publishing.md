# Social publishing runbook

Social publishing is delivered through [bundle.social](https://bundle.social). Atai
stores no social password or OAuth token: the founder connects accounts on
bundle.social's hosted portal, and Atai keeps one organization API key.

## Environment

| Variable | Purpose |
| --- | --- |
| `BUNDLE_SOCIAL_API_KEY` | Organization API key sent as `x-api-key`. Empty means the surfaces show an honest “not configured” panel and the social routes answer 503. |
| `BUNDLE_SOCIAL_WEBHOOK_SECRET` | Signing secret for `x-signature`. Empty means the webhook answers 503; the daily sweep still reconciles. |
| `BUNDLE_SOCIAL_API_BASE_URL` | Defaults to `https://api.bundle.social/api/v1`. |
| `SOCIAL_PUBLISHING_ENABLED` | `false` is the kill switch. Unset means on once the API key exists. |
| `SOCIAL_PUBLISHING_ROLLOUT_PERCENT` | `0`–`100`, stable per account. Default `100`. |

## Webhook

Register `https://atai.ink/api/webhooks/bundle-social` in the bundle.social
organization dashboard. Webhooks are organization-level and shared by every
team. `x-signature` is the lowercase hex HMAC-SHA256 of the raw request body.
The route is public at the proxy because bundle.social has no Atai session; the
signature is the authentication.

`post.published` updates the stored post, targets and permalink.
`post.externally-deleted` marks the post `needs_attention` (Atai does not delete
the founder's record automatically). `social-account.*`, `team.created` and
`team.updated` resync the team's accounts; `team.deleted` marks the workspace
failed and its open posts `needs_attention`. Unknown event types and unknown
teams are ignored.

## Platforms

The catalog supports all 15 bundle.social publishing networks: LinkedIn, X,
Facebook, Instagram, YouTube, TikTok, Threads, Pinterest, Reddit, Discord,
Slack, Bluesky, Mastodon, Google Business and Snapchat. The provider enum for
X is `TWITTER`; Google Business is `GOOGLE_BUSINESS`. Media is uploaded once and
shared by every selected platform.

YouTube, TikTok, Pinterest and Snapchat need media. YouTube and TikTok accept
one video; Pinterest accepts one image/video or a 2–5 image carousel; Snapchat
accepts one image/video. Pinterest, Reddit, Discord and Slack also need a
destination. Atai reads the connected account's `channels` during sync and the
composer offers them; the stored post carries `settings.<platform>` so a retry
uses the same board, subreddit or channel. A publish without one is rejected
before the charge; a draft may be saved without it.

## Marketing Studio

Studio's Create tab (`/project/<id>/studio?tab=create`) is the other entry point.
A connected business has the same Studio at `/business/<id>/growth/studio`
(nav: **Studio**). Its API is `/api/businesses/<id>/content-studio`, which
resolves the anchor project and calls the same Studio handlers; publishing uses
the business social workspace (`/api/businesses/<id>/social`), so the accounts
shown in the business Studio are the ones on the business Social page.
After a generation, the result panel shows the connected accounts and the same
composer used on `/project/<id>/social`. Publishing goes through
`POST /api/projects/<id>/social/from-content`, which reloads the creation by id
and attaches its media on the server. A generated image is stored as an inline
data URL, so the route uploads it to bundle.social's multipart endpoint; the
browser never posts the blob. A generated video is attached only when its
provider job exposes a public URL, and a draft keeps public URLs but not inline
image data. The caption starts from the creation body, then the brief, then the
title.

## Teams and accounts

One social workspace maps to one bundle team. The workspace owner is either a
connected business or a project; `social_workspaces.ownerType`/`ownerId` is
unique. A draft creates a local workspace only; the bundle team is created on
the first connect or publish. Accounts are unique per workspace and platform in
v1.

The daily `social.status` cron (`/api/admin/social/status-sweep`, `45 8 * * *`)
reconciles queued/scheduled posts, retries `delete_pending` workspaces and
settles posts the provider never received. It is the fallback, not a substitute
for the webhook.

## Money

`getSocialCosts().postCost` is editable at `/admin/billing/configuration` →
Social publishing (default 100 credits). A post is charged once when it leaves
draft, with ledger key `social_<postId>`. A definite 4xx rejection, a cancel
before processing, and a reconciliation that proves the provider never received
the post refund `social_<postId>_refund`. A timeout stays `queued`; do not
refund it until reconciliation finishes. Retrying a failed provider post does
not charge again; a post whose charge was already refunded is not retryable and
must be rewritten as a new post.

Plan gate: `publishSocial` is included from Premium Starter upward. Reads and
disconnect remain available after a downgrade; connect and the composer close.

## Failure handling

- **Provider 429** — surfaced to the founder; the client makes one bounded retry
  honouring `Retry-After`.
- **Provider 5xx / timeout** — post stays `queued` with `reconcileState: pending`.
  The sweep looks it up by bundle id or `referenceKey` before deciding.
- **Definite rejection** — post becomes `error`, the charge is refunded, and the
  provider message is shown.
- **Team deletion failure** — workspace becomes `delete_pending`; the daily sweep
  retries. Local posts, accounts and uploads are already gone.
- **Engine/account removed** — scheduled posts for that platform become
  `needs_attention`; the founder can cancel them from the post list.

## Key rotation

Rotate `BUNDLE_SOCIAL_API_KEY` in the bundle.social dashboard and Vercel
together. Rotate `BUNDLE_SOCIAL_WEBHOOK_SECRET` by updating both the bundle
dashboard and Vercel; deliveries signed with the old secret fail with 401 until
the new secret is live. No social tokens are stored in Atai, so no per-account
rotation is needed.

## Disable

Set `SOCIAL_PUBLISHING_ENABLED=false` to close new work without deleting stored
posts or accounts. Existing pages show the rollout panel, the composer and
connect button close, and the API returns 503 for new writes. Set it back to
empty/`true` to reopen.
