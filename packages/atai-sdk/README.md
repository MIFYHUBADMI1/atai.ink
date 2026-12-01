# @atai-group/sdk

Official Atai Runtime SDK — the typed client generated applications use to
communicate with the **Atai Runtime API**.

The SDK knows only Atai: its origin, its API key, and its capability
vocabulary. Provider implementation, provider credentials, routing, billing,
and storage are Atai infrastructure concerns and never appear in the SDK.

## Installation

```bash
npm install @atai-group/sdk@^1.1.1
```

Analytics requires **1.1.0 or newer**; **1.1.1** fixes the health response
shape and adds lazy construction, retries, timeouts, `userId` correlation and
local validation. The package is **ESM-only**.

## Initialization

```ts
import { Atai } from "@atai-group/sdk"

// Lazy: importing this module never throws without ATAI_API_KEY. The first
// call reports `atai_missing_api_key` if the key was never set.
export const atai = Atai.fromEnv()

// Explicit form, when you want options:
export const atai = new Atai({
  apiKey: process.env.ATAI_API_KEY!, // atai_<environment>_<secret>
  timeoutMs: 10_000,
  retry: { attempts: 2, baseDelayMs: 250, maxDelayMs: 4_000 },
  // baseUrl is optional; it defaults to Atai's production runtime origin.
})
```

A module-level `new Atai({ apiKey: process.env.ATAI_API_KEY! })` throws during
`next build`, a preview deploy, or a test run where the key is absent. Use
`Atai.fromEnv()` (or construct inside a request) instead.
`Atai.fromEnv().isConfigured()` reports whether a key was found without
throwing.

The client is an instance model — create one per credential/environment:

```ts
const dev = new Atai({ apiKey: process.env.ATAI_DEV_KEY! })
const prod = new Atai({ apiKey: process.env.ATAI_PROD_KEY! })
```

## Authentication

The SDK authenticates every request with your **Atai runtime API key**:

```http
Authorization: Bearer atai_<environment>_<secret>
```

This is a runtime application credential issued through the Atai dashboard —
it is *not* a user session and there is no refresh flow. Create keys, set
scopes, rotate, and revoke them in the Atai dashboard; the SDK simply uses
an existing key.

> **Two kinds of key.** A **runtime key** (`atai_<environment>_<secret>`) is a
> server-side secret: it can call every capability its scopes allow. A
> **publishable key** (`atai_<environment>_pk_<secret>`) is meant to ship in a
> page: it can only append analytics events and cannot read a summary or call a
> provider. Never put the runtime key in a browser bundle, and never use the
> publishable key on the server.
>
> Treat the runtime key like a password: keep it private, never commit it to
> Git, and rotate or revoke it from the Atai dashboard (Workspace → Runtime →
> API keys) if it leaks.

## AI usage

The SDK speaks Atai's capability vocabulary, not any provider's:

```ts
const result = await atai.ai.chat({
  model: "openai/gpt-5.2", // optional; Atai's default model is used otherwise
  messages: [
    { role: "system", content: "You are a helpful assistant." },
    { role: "user", content: "Write a haiku about databases." },
  ],
  temperature: 0.7,
  max_tokens: 200,
})

console.log(result.content)
console.log(result.model) // the model Atai actually used
console.log(result.usage?.totalTokens)
```

Fields map 1:1 onto the Atai Runtime `ai.text`/`chat` contract: `messages`,
`model`, `temperature`, `top_p`, `max_tokens`, `stop`, `frequency_penalty`,
`presence_penalty`, `seed`.

## Health check

Verify connectivity and credential status before/alongside real operations —
the "Atai Runtime connected" signal for generated applications:

```ts
const health = await atai.health.check()

console.log(health.status)                 // "operational"
console.log(health.requestId)              // correlation ID for support
console.log(health.identity.projectId)     // your project, from the key record
console.log(health.identity.environment)   // "development" | "production"
console.log(health.key.status)             // "active"
console.log(health.key.lastUsedAt)         // epoch ms, or undefined before first use
```

The health endpoint returns `{ ok: true, data: { status, requestId, identity,
key, lifecycle } }` — not the `capability`/`operation` envelope used by
invocations. The SDK normalizes it, so `health.check()` resolves the
`AtaiHealthResult` directly. `lifecycle` is the static list of runtime stages,
not per-request state. Health has a 5-second default timeout; pass
`{ timeoutMs: 2_500 }` for a tighter deploy probe.

## Product analytics

`atai.analytics` records what visitors and customers do, and reads the same
summary the Atai Growth page shows. Events are scoped to the project behind
the key; no third-party analytics account is involved.

```ts
await atai.analytics.track({
  events: [
    // visitorId is the anonymous device; userId is your own user id.
    { name: "signup", kind: "conversion", visitorId: visitorId, userId: user.id, path: "/signup" },
    { name: "purchase", kind: "conversion", visitorId: visitorId, userId: user.id, path: "/checkout", revenue: { amount: 49, currency: "USD" } },
    { name: "opened_pricing", kind: "custom", visitorId: visitorId, path: "/pricing" },
  ],
  // Optional batch idempotency key: a retry with the same key is dropped.
  idempotencyKey: "order-8291",
})

// Link an anonymous browser visitor to a signed-in user.
await atai.analytics.identify({ userId: user.id, visitorId: visitorId })

const summary = await atai.analytics.summary({ windowDays: 7 })
const funnel = await atai.analytics.funnel({
  windowDays: 7,
  steps: [{ type: "page", value: "/" }, { type: "page", value: "/pricing" }, { type: "event", value: "signup" }],
})
const retention = await atai.analytics.retention({ windowDays: 30, unit: "week", periods: 6 })
const timeline = await atai.analytics.timeline({ windowDays: 7, limit: 25 })
const raw = await atai.analytics.query({ windowDays: 7, limit: 500 })

console.log(summary.sessions, summary.pageViews, summary.bounceRate)
console.log(summary.medianSessionMs)          // time on the app
console.log(summary.topPages, summary.journeys, summary.topClicks)
console.log(summary.referrers, summary.directSessions)
console.log(summary.conversions, summary.customEvents)
console.log(summary.channels, summary.campaigns, summary.revenue)
console.log(summary.geo.countries, summary.forms, summary.intent)
```

A batch is 1–100 events; each event's `eventId` is its idempotency id, so a
retry that reuses it is not counted twice. The SDK validates name length,
property count, scalar values and payload size locally before the request.

For page views, route changes, clicks, time on page, scroll depth, forms,
rage/dead clicks, UTM/first-touch attribution and referral/direct traffic
without extra code, install the browser snippet with a **publishable** key. Put
the queue bootstrap first so an early conversion is not dropped while the
deferred script loads:

```html
<script>
  window.ataiAnalytics = window.ataiAnalytics || { q: [] };
  ["track", "event", "conversion", "identify", "pageview", "flush", "optOut", "optIn"].forEach(function (m) {
    window.ataiAnalytics[m] = window.ataiAnalytics[m] || function () {
      window.ataiAnalytics.q.push([m, arguments]);
    };
  });
</script>
<script defer src="https://atai.ink/atai-analytics.js"
        data-atai-key="atai_production_pk_..."></script>
```

After login, call `window.ataiAnalytics.identify(user.id)` so later browser
events carry the same `userId` as your server conversions. The snippet also
exposes `window.ataiAnalytics.conversion(name, properties, revenue?)`,
`window.ataiAnalytics.track(name, properties)` and `beforeSend(event)`, and
honours Do Not Track by default; `optOut()` / `optIn()` are available for
consent. The publishable key is write-only: reading a summary, funnel,
retention or export needs the server-side runtime key.

## Errors

Every failure is an `AtaiError` with a normalized code, the HTTP status when
one exists, and the server-provided `requestId` for support correlation:

```ts
import { AtaiError, isAuthenticationError, isRateLimitError, isRetryable } from "@atai-group/sdk"

try {
  await atai.ai.chat({ messages: [{ role: "user", content: "Hello" }] })
} catch (e) {
  if (e instanceof AtaiError) {
    console.error(e.code)        // runtime_* (from Atai) or atai_* (from the SDK)
    console.error(e.status)      // e.g. 401, 403, 429, 502
    console.error(e.requestId)   // correlation ID for support/debugging
    console.error(e.capability, e.operation) // e.g. "ai.text" / "chat"
    if (isRateLimitError(e)) {
      const waitMs = e.retry?.afterMs // safe retry metadata when provided
    }
    if (isRetryable(e)) {
      // back off, then retry once with the same eventId / idempotencyKey
    }
  }
}
```

`runtime_*` codes are Atai's normalized taxonomy — a provider failure
upstream arrives as, e.g., `runtime_provider_error` (502). The SDK never
reveals which provider Atai used, and there is nothing provider-specific to
handle.

## Retries and timeouts

Retries are opt-in and only apply to GET calls or calls that carry an
`idempotencyKey`, because retrying `analytics.track` without one could
double-count a conversion:

```ts
const atai = Atai.fromEnv(process.env, {
  timeoutMs: 10_000,                              // per request; 0 disables it
  retry: { attempts: 2, baseDelayMs: 250, maxDelayMs: 4_000 },
})
```

A `429` honors `Retry-After` in seconds or as an HTTP date. `atai_timeout` and
`atai_aborted` are distinct from `atai_network_error`, so a slow provider is
never mistaken for a cancelled request.

## Cancellation

Pass a standard `AbortSignal` — the SDK uses the platform's cancellation, no
custom protocol:

```ts
const controller = new AbortController()
setTimeout(() => controller.abort(), 5000)

try {
  await atai.ai.chat({ messages: [{ role: "user", content: "Long task?" }] }, { signal: controller.signal })
} catch (e) {
  // e.code === "atai_aborted" when cancelled by the caller
}
```

A default per-request timeout (60s) applies; cancellations and timeouts are
always reported as distinct `atai_aborted` / `atai_timeout` errors, never
masked as network or provider failures.

## What the SDK deliberately does NOT do

- **No provider access.** The SDK communicates exclusively with the Atai
  Runtime API. It never contacts a provider and contains no provider code,
  endpoints, or credentials.
- **No provider keys.** `OPENROUTER_API_KEY` and every other provider
  credential stay server-side at Atai. There is no field to set one.
- **No key management.** `createApiKey` / `rotateApiKey` / `revokeApiKey`
  are dashboard operations (Workspace → Runtime), not SDK operations. The
  SDK can only *check* a key's health, never mint or retire credentials.
- **No billing.** Credits, metering, and ledger writes are Atai's server
  responsibility. The SDK only exposes usage metadata included in a
  response; it does not persist anything.
- **No base-URL overrides per request.** The runtime origin comes from
  client configuration only; request parameters cannot redirect traffic.
- **No telemetry.** The SDK sends nothing anywhere except your requests to
  the Runtime API.
- **No secrets in storage.** The SDK never writes your API key to
  localStorage, cookies, or any store — your application owns credential
  handling.

## Security notes

- The API key is sent only as the `Authorization: Bearer` header to the
  configured Atai origin and is never logged, serialized into errors, or
  attached to thrown objects.
- Error messages and `JSON.stringify(error)` are safe to log: they contain
  only code/status/requestId/message.
- The package has **zero runtime dependencies** — it is pure `fetch` +
  standard JavaScript and runs in browsers, Node.js ≥ 18, serverless, and
  edge runtimes.

## License

UNLICENSED — proprietary to Atai.
