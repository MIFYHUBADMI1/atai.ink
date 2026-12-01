/**
 * The Atai SDK brief for a connected business.
 *
 * Pure string generation so the exact text is testable and the same brief is
 * served from the preview and the download. It describes only what Atai
 * actually does on this path: no repository import, no rebuild, no hosting or
 * database migration.
 *
 * It is written to be handed to a coding agent, so it is complete on its own:
 * every command, every file, every field name. It NEVER carries a credential —
 * the founder copies both keys from the onboarding UI, which shows the runtime
 * key once and lets them copy it without putting it in a downloadable file.
 */

import type { BusinessObjectiveId } from "@/lib/types/business-intake"

export const INTEGRATION_GUIDE_VERSION = "1.4"

export const CONNECTION_KEY_SCOPES = ["analytics"] as const

export interface IntegrationGuideInput {
  projectId: string
  businessName: string
  /** The live application address the founder entered. */
  appUrl?: string
  /** Present once a domain has been verified for this business. */
  verifiedHostname?: string
  /** Absolute Atai origin, e.g. https://atai.ink */
  apiBaseUrl: string
  /** What the founder said they want. Shapes the events we ask for. */
  objectives?: readonly BusinessObjectiveId[]
  generatedAt?: number
}

const PLACEHOLDER_KEY = "atai_production_<paste-the-runtime-key-from-Atai>"
const PLACEHOLDER_BROWSER_KEY = "atai_production_pk_<paste-the-browser-key-from-Atai>"

export interface TrackingEvent {
  name: string
  /** When to record it, in the founder's words. */
  when: string
}

/** The events every business should record, whatever it sells. */
const BASE_EVENTS: readonly TrackingEvent[] = [
  { name: "signup", when: "a new account is created" },
  { name: "purchase", when: "a payment succeeds (send `value` and `currency`)" },
]

/** Events that make the summary answer a specific goal. */
const OBJECTIVE_EVENTS: Partial<Record<BusinessObjectiveId, readonly TrackingEvent[]>> = {
  acquire_customers: [{ name: "lead_captured", when: "someone leaves an email or asks to be contacted" }],
  increase_revenue: [{ name: "checkout_started", when: "checkout opens, before payment" }],
  improve_marketing: [{ name: "cta_clicked", when: "a visitor presses the main call to action" }],
  improve_retention: [
    { name: "login", when: "an existing customer signs in" },
    { name: "subscription_renewed", when: "a recurring payment renews" },
  ],
  automate_operations: [{ name: "job_completed", when: "a background job or import finishes" }],
  improve_finances: [{ name: "refund_issued", when: "money is returned to a customer" }],
  improve_website: [{ name: "form_submitted", when: "a form on the site is submitted" }],
}

/**
 * The events worth recording for the goals this business picked, plus the two
 * that every business needs. Never more than eight, because a long list is a
 * list nobody implements.
 */
export function trackingPlanFor(objectives: readonly BusinessObjectiveId[] = []): TrackingEvent[] {
  const plan = [...BASE_EVENTS]
  for (const objective of objectives) {
    for (const event of OBJECTIVE_EVENTS[objective] ?? []) {
      if (!plan.some((existing) => existing.name === event.name)) plan.push(event)
    }
  }
  return plan.slice(0, 8)
}

function bullet(items: string[]): string {
  return items.map((item) => `- ${item}`).join("\n")
}

export function buildIntegrationGuide(input: IntegrationGuideInput): string {
  const generatedAt = new Date(input.generatedAt ?? Date.now()).toISOString()
  const apiBase = input.apiBaseUrl.replace(/\/+$/, "")
  const host = input.verifiedHostname ?? (input.appUrl ? safeHost(input.appUrl) : undefined)
  const plan = trackingPlanFor(input.objectives)
  const domainLine = input.verifiedHostname
    ? `Domain ownership verified: **${input.verifiedHostname}**`
    : `Domain ownership is not verified yet. Verify it on the business page before going live — the connection is only counted once the domain is proven yours.`

  return `# Connect ${input.businessName} to Atai — brief for your coding agent

SDK brief · v${INTEGRATION_GUIDE_VERSION} · generated ${generatedAt}
Project: \`${input.projectId}\`
${input.appUrl ? `Application: ${input.appUrl}\n` : ""}
> **How to use this file.** Give it to your coding agent and say: "follow this
> brief". It is complete: every command, file and field name is below, and no
> other document is needed. Work through the steps in order.

> This brief connects an application that already runs outside Atai. Atai does
> **not** import your repository, build your application, copy your code, or
> move your hosting or database. Nothing here changes how your application is
> built or where it runs.

## What you get

${bullet([
  "Product analytics for this business — page views, journeys, clicks, time on page, scroll depth, forms, UTM/first-touch attribution, geography, revenue, the events you send and the conversions you record — stored in Atai and scoped to this project.",
  "A connection Atai can prove: the first authenticated call from your application is recorded as the handshake.",
  "No third-party analytics account and no provider credentials in your code: Atai handles providers behind its runtime.",
])}

## Before you start

${bullet([
  domainLine,
  "Two credentials from Atai → this business → Getting started → Onboard Atai Analytics: the **publishable** browser key and the **runtime** server key. The runtime key is shown once — copy it into your secret manager before you close that screen.",
  "A place to store a secret on your server (environment variable or secret manager).",
  "Your coding agent, or a developer, able to deploy a small server-side change.",
])}

## Two keys, two jobs — do not mix them up

| Key | Where it lives | What it can do |
| --- | --- | --- |
| **Runtime key** \`atai_production_…\` | your server only (environment variable) | call the Atai Runtime API: \`analytics.track\`, \`analytics.summary\`, \`health.check\`, and any other capability you grant it |
| **Publishable key** \`atai_production_pk_…\` | public: it ships in the page | record page views, clicks and journeys from the browser. Nothing else — it cannot call a provider, read data or spend a credit |

The runtime key is a **secret**: never in client-side JavaScript, a mobile
bundle or a public repository. The publishable key is meant to be public; it
only ever writes analytics events for this one project. The SDK refuses a
\`_pk_\` key in the server client (\`atai_publishable_key\`), so a mistake fails
at construction instead of as a confusing \`403\` later.

## Step 1 — Install the SDK (server side)

\`\`\`bash
npm install @atai-group/sdk@^1.1.1
# pnpm add @atai-group/sdk@^1.1.1
# yarn add @atai-group/sdk@^1.1.1
\`\`\`

Analytics needs **1.1.0 or newer**; this brief targets **1.1.1**, which fixes
the health-check response shape and adds lazy construction, retries, timeouts,
\`userId\` correlation and local validation. Older 1.0.x packages do not ship
\`atai.analytics\`; if you see \`atai.analytics is undefined\`, upgrade first.

The package is **ESM-only** (\`import\`, not \`require\`). Next.js, Vite, \`tsx\`,
Deno, Bun and modern Node handle it. A CommonJS test runner or an old bundler
needs \`await import("@atai-group/sdk")\` or an ESM test environment.

Node 18 or newer. TypeScript types ship with the package — no \`@types\` package.
If your application is not Node/TypeScript, skip to "Plain HTTP" in the
reference at the end: every call is a single \`POST\`.

## Step 2 — Store the runtime key on your server

\`\`\`bash
# .env — server side only, never committed
ATAI_API_KEY=${PLACEHOLDER_KEY}
\`\`\`

Paste the runtime key from Atai → this business → Getting started →
**Connect your server**. It is shown once. If it leaks, rotate it there, update
\`ATAI_API_KEY\`, and redeploy.

## Step 3 — Create the client lazily

Do **not** construct the client at module load. A module-level
\`new Atai({ apiKey: process.env.ATAI_API_KEY! })\` throws during \`next build\`,
a preview deploy, a test run, or any environment without the key. Use the lazy
factory:

\`\`\`ts
// lib/atai.ts — one module, imported everywhere else
import { Atai } from "@atai-group/sdk"

// Atai.fromEnv() never throws at import. The first call throws
// \`atai_missing_api_key\` with an actionable message if the key is absent.
export const atai = Atai.fromEnv()
\`\`\`

If you prefer explicit construction, wrap it:

\`\`\`ts
import { Atai } from "@atai-group/sdk"

let client: Atai | null = null

export function getAtai(): Atai {
  if (!client) {
    if (!process.env.ATAI_API_KEY) throw new Error("ATAI_API_KEY is not set")
    client = new Atai({ apiKey: process.env.ATAI_API_KEY, timeoutMs: 10_000 })
  }
  return client
}
\`\`\`

\`Atai.fromEnv().isConfigured()\` is \`false\` when the key is missing, so a health
route or an admin banner can say so without throwing.

## Step 4 — Confirm the connection

\`\`\`ts
const health = await atai.health.check()
console.log(health.status, health.identity.projectId, health.identity.scopes)
console.log(health.key.status, health.key.lastUsedAt)
\`\`\`

The health endpoint returns:

\`\`\`json
{
  "ok": true,
  "data": {
    "status": "operational",
    "requestId": "rtreq_…",
    "identity": { "projectId": "…", "environment": "production", "apiKeyId": "…", "scopes": ["analytics"] },
    "key": { "status": "active", "lastUsedAt": 1796082910126 },
    "lifecycle": ["authenticated", "scope_validated", "…"]
  }
}
\`\`\`

\`lifecycle\` is the static list of runtime stages, not per-request state. The
SDK 1.1.1 accepts this shape directly; no fallback is needed.

The first successful call is Atai's proof that your application is genuinely
connected. It is recorded against this business and shown on the business page.
Run it once at boot, or from a deploy health check — not on every request. The
SDK gives health a 5-second default timeout; pass \`{ timeoutMs: 2_500 }\` for a
tighter deploy probe.

## Step 5 — Record the events that matter for this business

${plan.map((event) => `- \`${event.name}\` — ${event.when}`).join("\n")}

\`\`\`ts
await atai.analytics.track({
  events: [
    // A conversion is a thing the business wants to happen. It is counted
    // separately from ordinary events on the Growth page.
    { name: "signup", kind: "conversion", visitorId: visitorId, userId: user.id, path: "/signup", properties: { plan: "trial" } },
    // Revenue is optional, in major units; Atai stores minor units.
    { name: "purchase", kind: "conversion", visitorId: visitorId, userId: user.id, path: "/checkout", revenue: { amount: 49, currency: "USD" } },
    // A custom event is useful context, not a conversion.
    { name: "opened_pricing", kind: "custom", visitorId: visitorId, path: "/pricing" },
  ],
})
\`\`\`

Use \`kind: "conversion"\` for signup, purchase, booking, subscription — the
outcomes the business is judged on. Use \`kind: "custom"\` (or omit it) for
everything else. Both appear on the Growth page; conversions get their own
line so a founder can see them without reading a list of every event.

\`visitorId\` is the anonymous device id. \`userId\` is your own user id. Send both
when you know them; never use the user id as the visitor id.

Each event may also carry \`utm\`, \`firstTouch\`, \`geo\`, \`scrollDepth\`, \`form\`,
\`rageClick\`, \`deadClick\`, \`clickPosition\` and \`revenue\`; the browser snippet
fills the interaction fields automatically, and a trusted server may supply
coarse \`geo\` (never an IP). Revenue is never summed across currencies.

Rules Atai enforces: 1–100 events per call · name ≤ 100 characters · ≤ 20
properties per event · ≤ 500 characters per value · ≤ 8 KB per event · scalar
values only (string, number, boolean) · never send passwords, tokens or card
data — credential-like and PII-shaped property names are stripped · events are
kept 90 days.
The SDK checks these locally too, with a message naming the event index and
field, so a bad batch fails before it reaches the network.

### Correlate the browser and the server

A conversion counted on the server only joins the page views that led to it if
both carry the same ids:

1. The snippet stores an anonymous \`visitorId\` in \`localStorage.atai_vid\` and
   sends it with every browser event.
2. After login, call \`window.ataiAnalytics.identify(user.id)\`. It stores
   \`localStorage.atai_uid\` and sends one \`identify\` event with both ids.
3. On the server, send the same \`userId\` and the visitor id you received from
   the browser. A simple way to make it available is a first-party cookie:

\`\`\`js
// after the snippet has run, once
document.cookie = "atai_vid=" + localStorage.getItem("atai_vid") + "; path=/; SameSite=Lax"
\`\`\`

\`\`\`ts
// server: read the cookie your app set, then send both ids
await atai.analytics.track({
  events: [{ name: "signup", kind: "conversion", userId: user.id, visitorId: cookies().get("atai_vid")?.value }],
})
\`\`\`

Use an opaque id, never an email address, as \`userId\`. If you retry a batch,
reuse each event's \`eventId\` (or set \`idempotencyKey\` on the call) so a
conversion is not counted twice.

## Step 6 — Measure the pages in the browser

Before you install this, make sure your application's privacy notice tells visitors what is measured and that you have any consent or other lawful basis your jurisdiction requires. Atai does not obtain consent for your visitors and cannot verify that you have it; installing the snippet is your confirmation that you do. If consent is refused, call \`optOut()\` before any event is recorded.

Page views, route changes, clicks, time on page, scroll depth, forms,
rage/dead clicks, UTM/first-touch attribution and referral/direct traffic come
from a small script, using the **publishable** key. A cross-domain \`_atai\`
linker carries the visitor id to a second domain, and \`beforeSend(event)\` can
redact or drop an event. Install the queue bootstrap first, then the
deferred script — this is what stops a conversion fired before the script
loads from being dropped:

\`\`\`html
<script>
  window.ataiAnalytics = window.ataiAnalytics || { q: [] };
  ["track", "event", "conversion", "identify", "pageview", "flush", "optOut", "optIn"].forEach(function (m) {
    window.ataiAnalytics[m] = window.ataiAnalytics[m] || function () {
      window.ataiAnalytics.q.push([m, arguments]);
    };
  });
</script>
<script defer src="${apiBase}/atai-analytics.js" data-atai-key="${PLACEHOLDER_BROWSER_KEY}"></script>
\`\`\`

Create the key in Atai → this business → Getting started → **Onboard Atai
Analytics**, then either paste it in place of the placeholder, or store it in
your build environment as \`NEXT_PUBLIC_ATAI_PUBLISHABLE_KEY\` and render the
\`data-atai-key\` attribute from that value.

### Put it on every page, not one page

A snippet on one page measures one page. Put it in the file that wraps every page:

- **Next.js App Router** — \`app/layout.tsx\`, the root layout. A single route's
  \`page.tsx\` only measures that route.
- **Next.js Pages Router** — \`pages/_document.tsx\` inside \`<Head>\`, or
  \`pages/_app.tsx\` when it renders on every route.
- **React, Vite, Vue or Svelte SPA** — \`index.html\`. The script records
  \`history.pushState\` and \`replaceState\` route changes itself.
- **Plain HTML or another server template** — the shared header, layout or
  base template that every page renders.
- **WordPress, Shopify, Webflow or a site builder** — the theme-wide header
  (\`header.php\`, \`theme.liquid\`) or the site-wide custom-code/header setting.

Load the script from \`https://atai.ink/atai-analytics.js\`. If you copy the file
into your own app instead, also set
\`data-atai-endpoint="https://atai.ink/api/analytics/collect"\`: the default
endpoint is the script's own origin, so a self-hosted copy would post to your
site and nothing would arrive.

It records, without extra code:

- every page view, including single-page-app route changes;
- every click on a link, button or field, with a readable label;
- time on each page, and the total active time in a visit;
- where the visit arrived from: an external referrer host, or **direct** when
  the visitor typed the address, used a bookmark, or opened a link with no
  referrer.

The browser API has one call for each job:

| Browser call | Use it for |
| --- | --- |
| \`window.ataiAnalytics.track(name, properties)\` | a custom event that is not a conversion |
| \`window.ataiAnalytics.event(name, properties)\` | the same call under its older name |
| \`window.ataiAnalytics.conversion(name, properties, revenue)\` | a conversion that happens in the browser |
| \`window.ataiAnalytics.identify(userId)\` | after login, to join later events to the user |
| \`window.ataiAnalytics.pageview()\` | re-record the current URL after a virtual route change |
| \`window.ataiAnalytics.flush()\` | send queued events before a navigation |
| \`window.ataiAnalytics.optOut()\` / \`optIn()\` | record or withdraw consent |

### What one ordinary visit should send

Use this as the checklist after installing:

- first load → \`session_start\` and \`page_view\`
- each route change → \`page_leave\` (when the previous page was open for more
  than half a second) and \`page_view\`
- each click → \`click\`; each 25/50/75/90% scroll mark → \`scroll_depth\`
- tab hidden or page closed → \`page_leave\` with \`durationMs\`
- form focus and submit → \`form_start\` / \`form_submit\`
- after login → \`identify\`
- signup or purchase → \`conversion\`

Events are batched for up to five seconds and flushed with \`sendBeacon\` when
the tab is hidden. A very short visit can arrive as one batch after you leave
the site.

**If only one \`page_view\` arrives:** the snippet is on one page, not in the
shared layout. **If page views update but clicks and scroll do not:** the
snippet may be blocked by CSP or an ad blocker, the visitor may have Do Not
Track on, or the interactive content is inside an iframe. **If nothing
arrives:** check the key, the \`data-atai-key\` attribute and the browser
Network tab for \`POST /api/analytics/collect\`; a good response is
\`{"ok":true,"data":{"accepted":N}}\`.

A single visit cannot fill funnels or retention: those need visitors reaching
different steps, or returning in a later day or week. One page view is a
working snippet, not a finished measurement.

For a conversion that happens in the browser (after a form submit, a plan
click, a completed signup), call the script — no \`&&\` guard is needed now that
early calls are queued:

\`\`\`html
<script>
  window.ataiAnalytics.conversion("signup", { plan: "trial" })
  // or, for a non-conversion event:
  window.ataiAnalytics.track("opened_pricing")
</script>
\`\`\`

Consent and privacy: you are responsible for obtaining and honouring end-user
consent for analytics in your application; Atai does not obtain it for you.
The snippet respects Do Not Track by default, stores no cookies, no IP and no
user agent, and offers \`window.ataiAnalytics.optOut()\` and \`optIn()\`. Call
\`optOut()\` before any event when consent is refused or withdrawn. If your
policy requires measuring despite DNT, set \`data-atai-dnt="ignore"\` on the
script tag. The publishable key only appends events; it cannot read a summary,
call a provider or spend a credit.

Supply chain: keep the script on the Atai origin, add
\`crossorigin="anonymous"\`, and allow it in CSP with
\`script-src https://atai.ink\` and \`connect-src https://atai.ink\`. When you
vendor a pinned build, add an \`integrity\` hash and update it deliberately.

## Step 7 — Use every analytics capability

The integration is not finished at page views. These are all the analytics
calls the runtime key can make. Use each one that fits the product, behind
your server — never from the browser.

| Capability | Call | What it is for |
| --- | --- | --- |
| Record server events | \`atai.analytics.track({ events })\` | signup, purchase, booking, refund, job or any custom event |
| Link a visitor to a user | \`atai.analytics.identify({ userId, visitorId })\` | after login, so later conversions join earlier page views |
| Overview | \`atai.analytics.summary({ windowDays })\` | sessions, visitors, page views, pages, clicks, devices, referrers, channels, campaigns, geo, revenue, forms, scroll, friction, intent and signals |
| Drop-off | \`atai.analytics.funnel({ windowDays, steps, scope })\` | how many reach each step of a flow and where they leave |
| Retention | \`atai.analytics.retention({ windowDays, unit, periods })\` | whether a cohort comes back on later days or weeks |
| Session replay | \`atai.analytics.timeline({ windowDays, limit })\` | recent visits, event by event, with channel and intent |
| Raw export | \`atai.analytics.query({ windowDays, limit, filters })\` | normalized rows for CSV, a warehouse or custom analysis |
| Connection proof | \`atai.health.check()\` | the first authenticated call and the key's status |

The funnel, retention, timeline and query reads accept the same \`filters\`
object: \`path\`, \`event\`, \`device\`, \`channel\`, \`country\`, \`referrerHost\`,
\`userId\`, \`visitorId\` and \`sessionId\`. \`windowDays\` is 1–90; funnel steps are
\`{ type: "page" | "event", value }\` and need at least two; retention uses
\`unit: "day" | "week"\`; \`timeline\` and \`query\` take a \`limit\`. A result with
\`sampled: true\` is a floor, not an exact count.

\`\`\`ts
// one server module or admin route — never call these from the browser
const summary = await atai.analytics.summary({ windowDays: 30 })
const funnel = await atai.analytics.funnel({
  windowDays: 30,
  steps: [{ type: "page", value: "/" }, { type: "page", value: "/pricing" }, { type: "event", value: "signup" }],
  scope: "session",
})
const retention = await atai.analytics.retention({ windowDays: 30, unit: "week", periods: 6 })
const timeline = await atai.analytics.timeline({ windowDays: 7, limit: 25 })
const raw = await atai.analytics.query({ windowDays: 7, limit: 500, filters: { channel: "paid" } })
\`\`\`

Read the fields the founder needs, not only \`sessions\`: \`summary.sessions\`,
\`summary.pageViews\`, \`summary.medianSessionMs\`, \`summary.topPages\`,
\`summary.entryPages\`, \`summary.exitPages\`, \`summary.topClicks\`,
\`summary.journeys\`, \`summary.devices\`, \`summary.referrers\`,
\`summary.directSessions\`, \`summary.channels\`, \`summary.firstTouchChannels\`,
\`summary.campaigns\`, \`summary.referrerUrls\`, \`summary.geo.countries\`,
\`summary.geo.regions\`, \`summary.geo.cities\`, \`summary.revenue.byCurrency\`,
\`summary.conversionStats\`, \`summary.scroll\`, \`summary.forms\`,
\`summary.engagement\`, \`summary.heatmap\`, \`summary.intent\`,
\`summary.conversions\`, \`summary.customEvents\` and \`summary.signals\`. The same
numbers appear in this business's Atai
workspace (Growth → Product analytics) once events land — usually within a
minute. Both read the same summary, so the SDK and the dashboard cannot
disagree for the same window.

## Reliability: timeouts, retries and hot paths

A single \`analytics.track\` call is a real network round trip (roughly a
second from most regions). Do **not** await it in a login, registration or
checkout hot path. Send it after the response, or with your platform's
background primitive (\`waitUntil\` on Vercel/Cloudflare, \`ctx.waitUntil\` on
Workers, a queue elsewhere).

\`\`\`ts
const atai = Atai.fromEnv(process.env, {
  timeoutMs: 10_000,
  retry: { attempts: 2, baseDelayMs: 250, maxDelayMs: 4_000 },
})
\`\`\`

Retries are opt-in and only apply to GET calls or calls that carry an
\`idempotencyKey\`, because retrying \`analytics.track\` without one could
double-count a conversion. A \`429\` honors \`Retry-After\` in seconds or as an
HTTP date. \`isRetryable(error)\` is exported for your own loop.

## Handling errors

\`\`\`ts
import { AtaiError, isRetryable } from "@atai-group/sdk"

try {
  await atai.analytics.track({ events })
} catch (e) {
  if (e instanceof AtaiError) {
    console.error(e.code, e.status, e.requestId, e.capability, e.operation)
    if (isRetryable(e)) {
      // back off, then retry once with the same eventId / idempotencyKey
    }
  }
}
\`\`\`

The API key is never part of an \`AtaiError\` or its JSON. \`requestId\` is the
value to quote to support.

## Working with your coding agent

${bullet([
  "Add one server-side module that creates the Atai client lazily from `ATAI_API_KEY` (Step 3). Do not construct it at module load.",
  "Call `atai.health.check()` once at startup or in the deploy health check (Step 4).",
  "Send the events in Step 5 from code paths you already have — do not add new tracking infrastructure.",
  "Mark the outcomes the business cares about with `kind: \"conversion\"` (signup, purchase, booking); leave everything else as `custom`.",
  "Send both `visitorId` and `userId` on server events, and call `window.ataiAnalytics.identify(user.id)` after login (Step 5).",
  "Add the queue bootstrap and the browser snippet from Step 6 to the page layout, with the publishable key.",
  "Call `window.ataiAnalytics.conversion(name, properties, revenue)` where a conversion happens in the browser; the snippet already records page views, route changes, clicks, time on page, scroll, forms, UTM/first-touch attribution and the referrer.",
  "Build the read side behind the server key: use `summary` for the overview, `funnel` for drop-off, `retention` for cohorts, `timeline` for sessions and `query` for exports. Do not expose those reads through the publishable key or a public browser proxy.",
  "Use the shared `filters` on funnel, retention, timeline and query reads (`path`, `event`, `device`, `channel`, `country`, `referrerHost`, `userId`, `visitorId`, `sessionId`) so the founder can drill into a segment, and treat `sampled: true` as a floor, not an exact count.",
  "Keep the runtime key in server configuration. Do not add it to client bundles, and do not expose a proxy that forwards arbitrary capability calls.",
  "Never put the runtime key in the browser snippet, and never use the publishable key for `analytics.summary`, `funnel`, `retention`, `timeline` or `query` — it is write-only by design.",
  "Do not restructure the application, migrate the database, or change hosting for this integration.",
  "Do not import the repository into Atai and do not create a second project for this application.",
])}

## Troubleshooting

${bullet([
  "`TypeError: atai.analytics is undefined` — the installed SDK is older than 1.1.0. Run `npm install @atai-group/sdk@^1.1.1`.",
  "`atai_missing_api_key` at import/build time — the client was constructed at module load. Use `Atai.fromEnv()` or the lazy factory in Step 3.",
  "`atai_publishable_key` — a `_pk_` browser key was passed to the server client. Use the runtime key from **Connect your server**.",
  "`atai_insecure_base_url` — a plaintext `http:` base URL was used outside localhost. Use `https://atai.ink`.",
  "`401` on the Runtime API — the runtime key is missing, mistyped, revoked or expired. Issue a new one and redeploy.",
  "`401` from `/api/analytics/collect` — the snippet is using the runtime key. It needs the publishable key from Getting started → Onboard Atai Analytics.",
  "`403` on `analytics.summary` (or `funnel`/`retention`/`timeline`/`query`) — the key is publishable. Reading needs the server-side runtime key; the public key can only record events.",
  "`403` — the key does not hold the capability scope you called.",
  "`429` — rate limit or concurrency cap. Retry with backoff; do not loop.",
  "`atai_timeout` — the request exceeded `timeoutMs`. Raise it for a slow region, or lower the health probe to 2–5s.",
  "`atai_invalid_response` on health — the installed SDK is older than 1.1.1. Upgrade; the live `/health` payload is not wrapped in `capability`/`operation`.",
  "The business page still says “Waiting for your app” — the health check has not reached Atai. Confirm outbound HTTPS from your server and that you are calling the origin above.",
  "“Waiting for domain proof” — the application called successfully, but no domain is verified yet.",
])}

## Reference

- SDK docs and the full capability list: ${apiBase}/sdk
- Runtime API: \`POST ${apiBase}/api/runtime/v1\` with \`{ "capability": "analytics", "operation": "track", "input": { "events": [...] } }\`
- Health: \`GET ${apiBase}/api/runtime/v1/health\` — returns the unwrapped \`{ ok, data: { status, requestId, identity, key, lifecycle } }\` shape above.
- Plain HTTP, no SDK:

\`\`\`bash
curl -s ${apiBase}/api/runtime/v1 \\
  -H "Authorization: Bearer $ATAI_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{"capability":"analytics","operation":"track","input":{"events":[{"name":"signup","kind":"conversion","visitorId":"visitor-123","userId":"user-42","eventId":"evt-1"}]}}'

curl -s ${apiBase}/api/runtime/v1 \\
  -H "Authorization: Bearer $ATAI_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{"capability":"analytics","operation":"summary","input":{"windowDays":7}}'
\`\`\`

## What this key can do

This connection key is scoped to **${CONNECTION_KEY_SCOPES.join(", ")}**. Other Atai
capabilities (AI, search, email, payments and so on) exist, but they are not
granted to this key. Issue a separate key with the scopes you need from your
Atai workspace; this connection keeps working with its own key.

The browser key from Getting started is a different credential: it is publishable, it
ships in the page, and it can only append analytics events. It cannot read a
summary or call any provider.

## What Atai will never ask for

${bullet([
  "Your repository, or an import of your source code.",
  "Access to your hosting, database or CI.",
  "A rebuild of your application inside Atai.",
])}

If anything asks for those on this path, it is not this integration.

— Atai
${host ? `\nBusiness domain: ${host}` : ""}
`
}

function safeHost(url: string): string | undefined {
  try {
    return new URL(url).hostname
  } catch {
    return undefined
  }
}
