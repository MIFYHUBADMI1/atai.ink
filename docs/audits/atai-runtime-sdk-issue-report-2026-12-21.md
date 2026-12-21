# Atai Runtime / SDK issue report

> Source: external SDK probe against `https://atai.ink/api/runtime/v1` with
> `@atai-group/sdk@1.1.1`, development key, project
> `5054d10f-e438-4916-a117-86878f91526e`, on 2026-12-21. Preserved as
> reported; triage and fixes are tracked separately.

## Capability matrix (observed)

| Capability | Call | Result |
|---|---|---|
| health | `health.check()` | ✅ 200, but 2.0–4.4 s; two consecutive 5.003 s timeouts |
| analytics | `track`, `summary`, `timeline` | ✅ Works; idempotency and validation good |
| email | `send` (real domain) | ✅ 3.4–4.6 s, returns id; `replyTo`, html-only work |
| email | `send` (`qa@example.com`) | ❌ 502 `runtime_provider_error` |
| email | same `Idempotency-Key` twice | ❌ Two different message ids (not deduped) |
| ai.text | `ai.chat({messages})` | ❌ 502 `runtime_provider_error`, 8/8 attempts |
| ai.speak | `voice.synthesize({text})` | ❌ 422 "request body is invalid" |
| search.web | `search.web` | ✅ ~4 s |
| web.scrape | `web.scrape` | ✅ ~4.3 s |
| maps | `geocode` | ✅ ~3.3 s |
| calendar | `listBookings` | ⚠️ Works, but returns a booking titled "Mixify Hub and Ada Tester" with `location: https://app.cal.com/video/…` |
| notifications | `send` | ❌ 502 `runtime_provider_error` |
| payments | `listPayments` | ✅ ~5.9 s (empty feed) |
| payments | `createCheckout` invalid `productId` | ❌ 502 `runtime_provider_error` |
| payments | `listPayouts` | ⚠️ 422 with a clear "platform-account records" message |
| db | `db.query` | ❌ 501 `runtime_capability_unavailable` |
| vectors | `upsert` (768-dim) | ❌ 502 `runtime_provider_error` |

## P0 — blocks production use

**1. `ai.text/chat` always returns 502, with no diagnostics**
```
POST /api/runtime/v1
{"capability":"ai.text","operation":"chat","input":{"messages":[{"role":"user","content":"Say hi"}]}}
→ HTTP 502 {"ok":false,"error":{"code":"runtime_provider_error","message":"The upstream provider returned an error."}}
```
Reproduced 8 times across two days, 3.1–5.2 s each, both SDK and raw HTTP. Expected: a working default model, or a distinguishable error (`runtime_capability_unavailable` / `runtime_quota_exceeded` / `runtime_provider_timeout`) with `requestId`, provider status and `retryAfterMs`. Right now an app cannot tell "AI is off for this project" from "provider is down" from "bad request".

**2. `ai.speak` rejects the documented body**
```
{"capability":"ai.speak","operation":"synthesize","input":{"text":"Hello"}}
→ 422 runtime_invalid_request "The request body is invalid for this capability."
{"capability":"voice","operation":"synthesize","input":{"text":"Hello"}}
→ 501 runtime_capability_unavailable "The requested capability is not available."
```
The SDK sends `ai.speak`, so `voice.synthesize({text})` is unusable even though the SDK types and docs say `{ text }` is the contract. Fix: either implement `ai.speak` or return 501 from it too; the 422 sends developers hunting for a schema bug that does not exist.

**3. `db` is exposed by the SDK but returns 501**
`atai.db.query({ tableName: 'user', limit: 1 })` → `runtime_capability_unavailable`. The plan tells apps to use `atai.db` for cross-cutting reads (e.g. admin console) against the same database the Totalum SDK serves. Either enable it or remove it from the SDK/docs so nobody builds on it.

**4. No catalog discovery for payments**
`createCheckout` needs a `pdt_…` product id, but there is no `payments.listProducts()`. An app has to hardcode ids in env vars, and a wrong id returns 502 instead of `404 unknown_product`. Add a products endpoint (or expose product ids in `health.identity`) and validate `productId` with a 4xx that names the offending id.

**5. Email rejects placeholder recipients with 502**
`to: ['qa@example.com']` → 502 `runtime_provider_error`. This is a request-validation failure, not an upstream outage. Return 422 with `details: [{ path: 'to.0', message: 'recipient domain not allowed' }]`, and consider a sandbox mode that accepts `example.com` and logs instead of sending so dev keys are testable.

## P1 — correctness and operability

**6. Runtime errors never include a request id**
Health returns `requestId: rtreq_…`; every 4xx/5xx from `/api/runtime/v1` returns only `{code, message}`. No `x-request-id` header, no `Retry-After` on 502. The SDK types already support `requestId`, `capability`, `operation`, `retry.afterMs` — the runtime just never populates them. Support cannot correlate a failing call. Suggested envelope:
```json
{"ok":false,"error":{
  "code":"runtime_provider_error",
  "message":"…",
  "requestId":"rtreq_…",
  "capability":"ai.text",
  "operation":"chat",
  "retryable":true,
  "retryAfterMs":1500,
  "details":[{"path":"to.0","message":"…"}]
}}
```

**7. Email ignores `Idempotency-Key`**
Two `email.send` calls with `idempotencyKey: 'probe-email-idem-1'` produced two ids (`01a29882-606e…`, `01a29882-70bc…`). Analytics correctly returned `{accepted:0}` on replay; email does not. Because the SDK auto-retries 5xx/network when an idempotency key is present, a timeout after the provider accepted can double-send. Dedupe, or remove `options.idempotencyKey` from `email.send` and document that it is not idempotent.

**8. Health probe is flaky at its own default timeout**
`DEFAULT_HEALTH_TIMEOUT_MS = 5000`. Observed: 2.14 s success, then two consecutive `atai_timeout` at 5.003 s, later 4.40 s and 1.97 s success on the same endpoint. Every app is told to gate features on this probe, so a blip makes the console report "not connected". Fixes: raise the default to 10–15 s, cache server-side, return `latencyMs`, and document `check({ timeoutMs })` (we had to discover it in the `.d.ts`).

**9. Provider names leak, contradicting the provider-neutral promise**
- Calendar booking payloads contain `"location":"https://app.cal.com/video/…"`.
- Payments type comments repeatedly say "Dodo bills catalog products…", "Dodo product id".
- `listPayouts` is exported on the SDK client but can never succeed for app keys (422).

Apps are told they will never learn the provider. Sanitize video links through a runtime URL, remove vendor names from public types, and either delete `listPayouts` or mark it `@deprecated`/throw `runtime_capability_unavailable` at the SDK layer.

**10. Verify calendar tenant isolation**
`calendar.listBookings({limit:3})` returned a booking titled "15 min meeting between Mixify Hub and Ada Tester" for this project. If "Mixify Hub" is not this project, that is cross-tenant data exposure. Please confirm scoping.

**11. `notifications.send` returns 502**
`{channel:'probe', title:'Probe', body:'Hello'}` → 502. Same generic error. If realtime is not provisioned for a project, say 501 with the capability name; if it is, this needs provider diagnostics.

## P2 — SDK/API ergonomics and docs drift

**12. `search.web` result field mismatch**
Docs promise normalized `{ title, url, snippet }`; the SDK type and runtime return `description`. Either rename to `snippet` or document `description` (and keep `creditsUsed`).

**13. No capability manifest / feature detection**
`GET /api/runtime/v1/capabilities` → 404 HTML page. Apps need to know that `db`, `ai.speak`, `notifications` are unavailable before rendering UI. Add a JSON manifest: `{ capabilities: [{ name, operations, status: 'available'|'unavailable', limits }] }`, and return JSON (not HTML) for unknown `/api/*` paths. Optionally expose `atai.capabilities()`.

**14. Latency is high for UI-facing calls**
3–6 s for search, email, payments, calendar, health. `listPayments` took 5.9 s on an empty feed. Publish p50/p95 per capability and consider regional edge/caching; at minimum document realistic timeouts so apps set spinners correctly.

**15. Pagination and filters**
`listPayments` only has `limit` + `pageFull`. Admin revenue screens need date ranges and cursors. Add `cursor`/`nextCursor`, `from`/`to`.

**16. Email result is thin**
`{ id }` only: no per-recipient accepted/rejected, no delivery status, no `List-Unsubscribe` / `List-Unsubscribe-Post` support. Waitlist products send bulk launch mail; without unsubscribe headers this is a compliance problem. Add per-recipient results and platform-injected unsubscribe headers.

**17. Vectors need embeddings but the SDK has no embed helper**
`vectors.upsert` requires 768-dimension values, yet 1.1.1 exposes no `ai.embed`. The only way to get embeddings is an external provider, which the runtime mandate forbids. Add `ai.embed` (or accept `{ text }` and embed server-side). Also, a 768-dim zero vector returned 502; if zero vectors are invalid, return 422 `invalid_vector`.

**18. AI input surface contradicts the documented contract**
`AiChatInput` advertises `model`, `temperature`, `top_p`, `max_tokens`, `stop`, `frequency_penalty`, `presence_penalty`, `seed`, while the integration guide says "never send a model" and lists only `{ messages }`. Decide one contract and align types, docs and playground.

**19. `createSubscription` has no lifecycle methods**
It charges immediately (SDK notes "Real charge — not retried") but there is no `getSubscription` / `cancelSubscription`, and no event/webhook when checkout or subscription state changes. Apps are left polling `listPayments`.

**20. `calendar.createBooking` needs `eventTypeId` with no way to list event types**
Same discovery gap as products. Add `calendar.listEventTypes()`.

**21. Minor**
- `health.identity.scopes` is `[]` while all capabilities are reachable — populate it or document that empty means unrestricted.
- `analytics.summary` returns ~40 fields with duplicates (`topEvents` / `eventCounts` / `customEvents`); publish a versioned schema.
- Add a default retry policy for idempotent reads (health, `listPayments`) and honor `Retry-After` (the SDK already parses it; the runtime never sends it).
- `AtaiError` could expose a `retryable` getter (the helper exists but is not a property).

## What already works well

- Analytics: `track` idempotency (`accepted:0` on replay), precise client-side validation (`properties.nested must be a string, number or boolean`), `summary`/`timeline` are rich and fast.
- Email: real-domain delivery, `replyTo`, html-only bodies.
- Search, scrape, maps, calendar reads return clean normalized shapes.
- Errors never leak the key; `AtaiError` fields and `isRetryable` are well designed.
- Health identity (`projectId`, `environment`, `apiKeyId`, lifecycle) is genuinely useful for diagnostics.

## Suggested priority

1. Make `ai.text` work or return an actionable code; add request ids and `Retry-After` to every error.
2. Fix `ai.speak` (501 vs 422) and either enable or remove `db`.
3. Payment product discovery + 4xx for unknown `productId`; email recipient validation and idempotency.
4. Health timeout/caching, capability manifest, provider-name sanitization, calendar isolation check.
5. Docs drift: `snippet` vs `description`, Dodo/Cal.com references, AI input options, `listPayouts`.

## Live probe — 2026-12-21 (development key)

A second pass ran the full capability matrix against production with a
short-lived development key. Results that changed the diagnosis:

| Call | Observed | Diagnosis |
|---|---|---|
| `health.check` | 200, 1.1–3.3 s | Healthy; no timeout at the default 5 s this run |
| `ai.text/chat` (no model) | 502 `runtime_provider_error` | **Default model was the failure**, not the capability |
| `ai.text/chat` (`nvidia/nemotron-3.5-lightning:free`) | 200, 15–18 s | Works; slow but valid |
| `ai.text/completion` (no model) | 502 | Same default-model failure |
| `ai.speak` (`{ text }`) | 501 | No default voice/model configured |
| `ai.embed` / `ai.text/embed` | 501 | Cloudflare credentials absent on this deployment |
| `search.web`, `web.scrape`, `maps.geocode` | 200, 3–4 s (maps 30 s cold) | Working |
| `calendar.listBookings` | 200 | Returned a booking from another project, with a `app.cal.com` video URL |
| `payments.createCheckout` (`pdt_invalid_probe`, malformed id) | 502 | Unknown product id surfaced as a provider outage |
| `payments.listPayouts` | 422 | Correct refusal; platform-account records |
| `db.query` | 501 | Project has no Totalum application database binding |
| `vectors.upsert` | 501 | Cloudflare credentials absent |
| `notifications.send` | 501 | Supabase credentials absent |
| `email.send` (`qa@example.com`) | 422 | Reserved-recipient validation now works |
| `email.send` same `Idempotency-Key` twice | Two ids | Caller idempotency key was ignored |
| Analytics `track` replay | `accepted: 0` | Idempotent |
| Runtime 4xx/5xx | `requestId`, `retryable`, `x-request-id` present | Diagnostics now work |

Fixes applied after this probe:

1. Default text model changed to `nvidia/nemotron-3.5-lightning:free`, which
   answered successfully. `ai.text/chat` and `ai.text/completion` now work
   without an explicit model.
2. `ai.speak` gets a documented default voice (Rachel,
   `21m00Tcm4TlvDq8ikWAM`) and model (`eleven_multilingual_v2`); env vars
   still override both.
3. Calendar bookings are stamped with `_ataiProjectId` /
   `_ataiApiKeyId` / `_ataiEnvironment` at creation and `listBookings` only
   returns bookings carrying the caller's project id. Unscoped legacy
   bookings are hidden, and a `cal.com` video URL is reported as
   `Video call` instead of leaking the provider host.
4. A caller `Idempotency-Key` is forwarded to the email and payment
   providers, so a repeated logical send is deduped at the provider.
5. A payment `productId` must match `pdt_…`; a provider 404 becomes a 422
   naming the product id instead of a 502.
6. `provider_unavailable` messages are forwarded when the adapter wrote a
   neutral, actionable sentence (for example “no application database yet”).
7. `health.check` now returns `x-request-id` on success.

Still deployment configuration, not code: `ai.embed`, `vectors` and
`notifications` need Cloudflare and Supabase credentials. `db` needs a
project with a generated application database. `maps.geocode` was 30 s on a
cold call and 3.2 s warm; that needs provider-latency work rather than a
correctness fix.

`ai.speak` now reaches ElevenLabs with the default voice/model, and the
provider answers **402 Payment Required**: the platform's voice quota or plan
is exhausted. Every voice/model pair fails the same way, so this is not a
caller or code defect. The adapter classifies 402 as
`runtime_provider_not_entitled` (503, not retryable) and 401/403 as
`runtime_capability_unavailable` (501), instead of a retryable 502. To make
speech work, the Atai ElevenLabs account needs quota; no code change can
substitute for that.

`ai.text/chat` now answers without an explicit model in 6.7 s.
`ai.text/completion` also answers but took 31.8 s on the default reasoning
model. The caller can pass a smaller `max_tokens` or a faster model; the
default is chosen for availability, not latency.

## Broad matrix after the fixes

Every registered capability and operation was called with a small, valid
input. The results separate working code from missing platform credentials or
paid model access:

| Capability | Result |
|---|---|
| `ai.text/chat` | 200 (default model, 5–7 s) |
| `ai.text/completion` | 200 (default model, 32 s; caller can bound `max_tokens`) |
| `ai.text/embed`, `ai.embed` | 501 — Cloudflare credentials absent |
| `ai.speak` | 503 — ElevenLabs quota exhausted (provider 402) |
| `ai.speech` | 200 — OpenRouter TTS; use this for working voice output while the ElevenLabs quota is restored |
| `ai.image` | 503 — the image model is not available on the platform account |
| `ai.video` | 502 — the default video model is rejected by the provider |
| `ai.vision` | 501 — the free vision endpoint is unavailable; other free vision models are rate-limited |
| `ai.transcribe` | 503 — Whisper is a paid model on the platform account |
| `search.web`, `web.scrape` | 200 |
| `maps` (all 8 operations) | 200 — geocode, reverse, search, isochrone, directions, matrix, tiles, style, static image |
| `email` | 200; same `Idempotency-Key` returns the same provider id |
| `calendar` | 200; list returns only this project’s stamped bookings |
| `vectors` (upsert/search/delete) | 501 — Cloudflare credentials absent |
| `db` (query/create/edit/delete) | 501 — this project has no generated application database |
| `analytics` (track/summary/funnel/retention/timeline/query/export) | 200; funnel and retention use their documented object/unit shapes |
| `payments` (checkout/subscription) | 422 for an invalid product id; list operations are project-scoped |
| `notifications` | 501 — Supabase credentials absent |

The remaining non-200s are platform provisioning, not runtime code:
Cloudflare, Supabase, a Totalum application database, and paid model access
for image, video and transcription. `ai.vision` needs a vision model that is
not rate-limited on the free tier. None of these should be reported as a
retryable provider outage, and the adapter now classifies quota/credential
failures as non-retryable.

## Builder-plan readiness — LaunchList

A plan can look correct and still fail because it names SDK methods that do not exist. The `LaunchList-build-plan.md` probe (published SDK 1.1.1, live development key) produced:

| Plan call | Result |
| --- | --- |
| `atai.health.check()` | 200 with SDK 1.1.1; **fails with `atai_invalid_response` on 1.1.0** |
| `atai.ai.chat()` | 200, but the free default (`nvidia/nemotron-3.5-lightning:free`) returns its reasoning text |
| `atai.ai.generate()` | **does not exist** — `TypeError` |
| `atai.analytics.getMetrics()` | **does not exist** — `TypeError` |
| `atai.payments.process()` | **does not exist** — `TypeError` |
| `atai.payments.payout()` | **does not exist** — `TypeError` |
| `atai.rewards.track()` | **namespace does not exist** — `TypeError` |
| `atai.payments.createCheckout()` with a placeholder `pdt_…` | 422 `runtime_invalid_request` |
| `atai.payments.listPayments()` | 200 |
| `atai.email.send()` | 200 |
| `atai.analytics.track()` / `summary()` | 200 |
| `atai.voice.synthesize({ text })` | **200** via the OpenRouter fallback (about 7–34 s); a pinned ElevenLabs voice still returns 503 |
| `atai.notifications.send()` | 501 `runtime_capability_unavailable` (no realtime provider) |
| `atai.db.query()` | 501 until the app database exists |
| `atai.search.web()` / `atai.web.scrape()` | 200 (not used by LaunchList) |

### Code fix: `ai.speak` fallback

`ai.speak` now registers an OpenRouter speech fallback after ElevenLabs. When ElevenLabs is unavailable and the caller did **not** pin a `voiceId`/`model`, the runtime returns platform-voice audio instead of a 503. A pinned ElevenLabs voice is never silently swapped; the original provider failure is preserved. The router also now tries the next provider when the primary credential is absent (`ProviderNotConfiguredError`), not only when the provider answered with an error. The fallback candidate is metered independently, so `ai.speak` gained a legacy flat price; without it the fallback was denied with `runtime_pricing_unconfigured` before it ran.

### Plan fix: `LaunchList-build-plan.md`

The plan now has an authoritative runtime contract at the top and no longer names `ai.generate`, `analytics.getMetrics`, `payments.process`, `payments.payout` or `rewards`. It scopes the build to the capabilities LaunchList actually uses, pins SDK 1.1.1, tells the builder to use `openai/gpt-4o-mini` for user-facing copy, and requires real `LAUNCHLIST_PRO_PRODUCT_ID` / `LAUNCHLIST_PRO_ANNUAL_PRODUCT_ID` values before checkout. Without those product ids the UI says "Payments are not configured yet" instead of sending a placeholder.

### What still needs provisioning, not code

- Real catalog product ids for checkout/subscriptions.
- A realtime provider (Supabase) if any plan requires `notifications`.
- ElevenLabs quota if a caller pins an ElevenLabs voice; the platform voice fallback needs no quota.
