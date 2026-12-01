/**
 * The Atai SDK brief for a connected business.
 *
 * Pure string generation so the exact text is testable and the same brief is
 * served from the preview and the download. It describes only what Atai
 * actually does on this path: no repository import, no rebuild, no hosting or
 * database migration.
 *
 * It is written to be handed to a coding agent, so it is complete on its own:
 * every command, every file, every field name. The only credential it can carry
 * is a scoped runtime key, and only in the downloadable copy.
 */

import type { BusinessObjectiveId } from "@/lib/types/business-intake"

export const INTEGRATION_GUIDE_VERSION = "1.1"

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
  /** Secret only in the downloadable copy; the preview uses a placeholder. */
  keySecret?: string
  keyPrefix?: string
  /** What the founder said they want. Shapes the events we ask for. */
  objectives?: readonly BusinessObjectiveId[]
  generatedAt?: number
}

const PLACEHOLDER_KEY = "atai_production_<your-key>"
const PLACEHOLDER_BROWSER_KEY = "atai_production_pk_<your-browser-key>"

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
  const key = input.keySecret ?? PLACEHOLDER_KEY
  const host = input.verifiedHostname ?? (input.appUrl ? safeHost(input.appUrl) : undefined)
  const plan = trackingPlanFor(input.objectives)
  const domainLine = input.verifiedHostname
    ? `Domain ownership verified: **${input.verifiedHostname}**`
    : `Domain ownership is not verified yet. Verify it on the business page before going live — Atai only trusts events from a business it can prove is yours.`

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
  "Product analytics for this business — page views, journeys, clicks, time on page, referral vs direct traffic, the events you send and the conversions you record — stored in Atai and scoped to this project.",
  "A connection Atai can prove: the first authenticated call from your application is recorded as the handshake.",
  "No third-party analytics account and no provider credentials in your code: Atai handles providers behind its runtime.",
])}

## Before you start

${bullet([
  domainLine,
  "A place to store a secret on your server (environment variable or secret manager).",
  "Your coding agent, or a developer, able to deploy a small server-side change.",
])}

## Two keys, two jobs — do not mix them up

| Key | Where it lives | What it can do |
| --- | --- | --- |
| **Runtime key** \`atai_production_…\` | your server only (environment variable) | call the Atai Runtime API: \`analytics.track\`, \`health.check\`, and any other capability you grant it |
| **Publishable key** \`atai_production_pk_…\` | public: it ships in the page | record page views, clicks and journeys from the browser. Nothing else — it cannot call a provider, read data or spend a credit |

The runtime key is a **secret**: never in client-side JavaScript, a mobile
bundle or a public repository. The publishable key is meant to be public; it
only ever writes analytics events for this one project.

## Step 1 — Install the SDK (server side)

\`\`\`bash
npm install @atai-group/sdk@^1.1.0
# pnpm add @atai-group/sdk@^1.1.0
# yarn add @atai-group/sdk@^1.1.0
\`\`\`

Analytics needs **1.1.0 or newer**. Older 1.0.x packages do not ship
\`atai.analytics\`; if you see \`atai.analytics is undefined\`, upgrade the
package before changing any application code.

Node 18 or newer. TypeScript types ship with the package — no \`@types\` package.
If your application is not Node/TypeScript, skip to "Plain HTTP" in the
reference at the end: every call is a single \`POST\`.

## Step 2 — Store the runtime key on your server

\`\`\`bash
# .env — server side only, never committed
ATAI_API_KEY=${key}
\`\`\`

${input.keySecret ? `This key was issued for this business only (prefix \`${input.keyPrefix ?? "atai_…"}\`). It is shown once; if it leaks, rotate it in Atai → this business → Getting started → **Connect your server**, then update \`ATAI_API_KEY\` and redeploy.\n` : `Create a runtime key in Atai → this business → Getting started → **Connect your server**, then replace the placeholder above.\n`}

## Step 3 — Create the client, once

\`\`\`ts
// lib/atai.ts — one module, imported everywhere else
import { Atai } from "@atai-group/sdk"

export const atai = new Atai({ apiKey: process.env.ATAI_API_KEY! })
\`\`\`

## Step 4 — Confirm the connection

\`\`\`ts
const health = await atai.health.check()
console.log(health.identity.projectId, health.identity.scopes)
\`\`\`

The first successful call is Atai's proof that your application is genuinely
connected. It is recorded against this business and shown on the business page.
Run it once at boot, or from a deploy health check — not on every request.

## Step 5 — Record the events that matter for this business

${plan.map((event) => `- \`${event.name}\` — ${event.when}`).join("\n")}

\`\`\`ts
await atai.analytics.track({
  events: [
    // A conversion is a thing the business wants to happen. It is counted
    // separately from ordinary events on the Growth page.
    { name: "signup", kind: "conversion", visitorId: userId, path: "/signup", properties: { plan: "trial" } },
    { name: "purchase", kind: "conversion", visitorId: userId, path: "/checkout", properties: { value: 49, currency: "USD" } },
    // A custom event is useful context, not a conversion.
    { name: "opened_pricing", kind: "custom", visitorId: userId, path: "/pricing" },
  ],
})
\`\`\`

Use \`kind: "conversion"\` for signup, purchase, booking, subscription — the
outcomes the business is judged on. Use \`kind: "custom"\` (or omit it) for
everything else. Both appear on the Growth page; conversions get their own
line so a founder can see them without reading a list of every event.

Rules Atai enforces: 1–100 events per call · name ≤ 100 characters · ≤ 20
properties per event · ≤ 500 characters per value · ≤ 8 KB per event · scalar
values only (string, number, boolean) · never send passwords, tokens or card
data — credential-like property names are stripped · events are kept 90 days.

## Step 6 — Measure the pages in the browser

Page views, route changes, clicks and time on page come from a small script,
using the **publishable** key:

\`\`\`html
<script defer src="${apiBase}/atai-analytics.js" data-atai-key="${PLACEHOLDER_BROWSER_KEY}"></script>
\`\`\`

Create the key in Atai → this business → Getting started → **Onboard Atai Analytics**, then
either paste it in place of the placeholder, or store it in your build environment as
\`NEXT_PUBLIC_ATAI_PUBLISHABLE_KEY\` and render the \`data-atai-key\` attribute from that value.
Add the line to the \`<head>\` of every page — one layout or template file is enough in most
frameworks.

It records, without extra code:

- every page view, including single-page-app route changes;
- every click on a link, button or field, with a readable label;
- time on each page, and the total active time in a visit;
- where the visit arrived from: an external referrer host, or **direct** when
  the visitor typed the address, used a bookmark, or opened a link with no
  referrer.

For a conversion that happens in the browser (after a form submit, a plan
click, a completed signup), call the same script:

\`\`\`html
<script>
  window.ataiAnalytics && window.ataiAnalytics.conversion("signup", { plan: "trial" })
  // or, for a non-conversion event:
  window.ataiAnalytics && window.ataiAnalytics.track("opened_pricing")
</script>
\`\`\`

The publishable key only appends events. It cannot read a summary, call a
provider or spend a credit — the server-side runtime key does the reading.

## Step 7 — Check it arrived

\`\`\`ts
const summary = await atai.analytics.summary({ windowDays: 7 })
console.log(summary.sessions, summary.pageViews, summary.medianSessionMs)
console.log(summary.topPages, summary.journeys, summary.topClicks)
console.log(summary.referrers, summary.directSessions)
console.log(summary.conversions, summary.customEvents)
\`\`\`

The same numbers appear in this business's Atai workspace (Growth → Product
analytics) once events land — usually within a minute. Both read the same
summary, so the SDK and the dashboard cannot disagree for the same window.

## Working with your coding agent

${bullet([
  "Add one server-side module that creates the Atai client from `ATAI_API_KEY` (Step 3).",
  "Call `atai.health.check()` once at startup or in the deploy health check (Step 4).",
  "Send the events in Step 5 from code paths you already have — do not add new tracking infrastructure.",
  "Mark the outcomes the business cares about with `kind: \"conversion\"` (signup, purchase, booking); leave everything else as `custom`.",
  "Add the browser snippet from Step 6 to the page layout, with the publishable key.",
  "Call `window.ataiAnalytics.conversion(...)` where a conversion happens in the browser; the snippet already records page views, route changes, clicks, time on page and the referrer.",
  "Keep the runtime key in server configuration. Do not add it to client bundles, and do not expose a proxy that forwards arbitrary capability calls.",
  "Never put the runtime key in the browser snippet, and never use the publishable key for `analytics.summary` — it is write-only by design.",
  "Do not restructure the application, migrate the database, or change hosting for this integration.",
  "Do not import the repository into Atai and do not create a second project for this application.",
])}

## Troubleshooting

${bullet([
  "`TypeError: atai.analytics is undefined` — the installed SDK is older than 1.1.0. Run `npm install @atai-group/sdk@^1.1.0`.",
  "`401` on the Runtime API — the runtime key is missing, mistyped, revoked or expired. Issue a new one and redeploy.",
  "`401` from `/api/analytics/collect` — the snippet is using the runtime key. It needs the publishable key from Getting started → Onboard Atai Analytics.",
  "`403` on `analytics.summary` — the key is publishable. Reading needs the server-side runtime key; the public key can only record events.",
  "`403` — the key does not hold the capability scope you called.",
  "`429` — rate limit or concurrency cap. Retry with backoff; do not loop.",
  "The business page still says “Waiting for your app” — the health check has not reached Atai. Confirm outbound HTTPS from your server and that you are calling the origin above.",
  "“Waiting for domain proof” — the application called successfully, but no domain is verified yet.",
])}

## Reference

- SDK docs and the full capability list: ${apiBase}/sdk
- Runtime API: \`POST ${apiBase}/api/runtime/v1\` with \`{ "capability": "analytics", "operation": "track", "input": { "events": [...] } }\`
- Health: \`GET ${apiBase}/api/runtime/v1/health\`
- Plain HTTP, no SDK:

\`\`\`bash
curl -s ${apiBase}/api/runtime/v1 \\
  -H "Authorization: Bearer $ATAI_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{"capability":"analytics","operation":"track","input":{"events":[{"name":"signup","kind":"conversion","visitorId":"visitor-123"}]}}'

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
