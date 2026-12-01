# Changelog

All notable changes to Atai will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added — Full first-party product analytics

- **Clickstreams, attribution and campaigns.** The snippet records scroll depth, form start/submit, rage/dead clicks, click coordinates, UTM parameters and a durable first touch, with a `_atai` cross-domain linker and a `beforeSend(event)` redaction hook. The full referrer URL is kept (cleaned of credentials and sensitive query keys) instead of only its host.
- **Geography, revenue and engagement.** The collector reads coarse edge geography and never stores an IP; conversions accept `revenue: { amount, currency }` and are stored in integer minor units, never summed across currencies. The summary adds channels, campaigns, referrer URLs, country/region/city rollups, revenue by currency, average order value, unique converters, conversion rate, scroll depth, form completion, friction and an intent band.
- **The analytics page now says which collector signals are missing.** `lib/analytics/product/diagnostics.ts` checks page views, route changes, clicks, page-leave time, scroll and optional conversions, shows the event types Atai has actually received, and gives the three likely causes instead of leaving a wall of empty cards. The snippet also uses the current address for `pageview()` and polls the address as a fallback when a router bypasses the wrapped history methods.
- **Fix: every snippet batch was a 422.** The snippet attached `channel` to each event, but the collector's strict event schema did not allow that field, so a `page_view` was queued, sent and rejected with `422 VALIDATION` — the analytics page stayed empty. The snippet no longer sends `channel` (the server derives it from UTM and the referrer), the schema accepts the legacy field for cached snippets and ignores it, and the exact snippet payload is now a route regression test.
- **The analytics page is live and prints what it received.** The business analytics page now polls its own business-addressed endpoint every 15s, shows a live/pause/refresh bar, and logs `[Atai analytics] data received` to the browser console with sessions, visitors, page views, event names, top pages, top clicks, recent timeline and missing signals. `window.__ataiAnalyticsDebug.latest` holds the last payload. A failed poll keeps the last view and shows the error. The snippet also has an opt-in `?atai_debug=1` / `data-atai-debug="1"` mode that logs the loaded endpoint, queued events and collector response.
- **The brief is a full onboarding runbook, not only an SDK reference.** v1.6 adds an opt-in `?atai_debug=1` console mode to the snippet and the brief; v1.5 added a 25-stack install table (Next.js, Remix, Astro, Nuxt, SvelteKit, Gatsby, Angular, Laravel, Rails, Django, ASP.NET, WordPress, Shopify, Webflow, Wix, Squarespace, Framer, Ghost, HubSpot, Drupal, Joomla, Magento, BigCommerce, static sites and native apps through a backend), a 60-second browser/server smoke test, a symptom-to-fix table (`401`, `403`, `422`, `429`, `accepted: 0`, one page view, missing clicks, empty funnels/retention, duplicates, zero revenue), and a "How to get better data" playbook (stable event names, ordered funnel, browser↔server correlation, UTM, safe properties, duplicate avoidance, hot-path rules, and event sets for SaaS, ecommerce, lead gen and content).
- **The brief now explains what a working visit should send.** v1.4 adds per-framework install locations (root layout, `_document`, `index.html`, shared header), the expected event sequence (`session_start`, `page_view`, `click`, `scroll_depth`, `page_leave`, `identify`, `conversion`), and the three failure modes: one page view means one page has the snippet, page views without clicks points at CSP/ad-block/DNT/iframes, and no events points at the key or `data-atai-key`. It also says a single visit cannot fill funnels or retention. The analytics page shows a setup-check card when core signals are missing.
- **The downloaded brief now maps every analytics capability.** v1.3 names every server method (`track`, `identify`, `summary`, `funnel`, `retention`, `timeline`, `query`, `health.check`) and every browser call (`track`, `conversion`, `identify`, `pageview`, `flush`, `optOut`, `optIn`), explains what each is for, documents the shared filters and `sampled` flag, and tells the coding agent to build the read side behind the server key instead of stopping at page views.
- **Analytics onboarding hands the keys over after the brief.** The setup modal now keeps the work first: both the AI-agent and manual paths offer the downloadable brief, the manual path says to download it and follow it for detailed help, and the two credentials sit below in "After your agent or team finishes". Each key stays hidden behind Generate/Show, with an explain dialog that covers its role, where it goes, what it can and cannot do, and what to do if it leaks.

- **A dedicated business analytics workspace.** `/business/<id>/analytics` puts the comparison, signals, funnel, retention, entry/exit pages, referrer addresses and recent session timelines on one page, with 7/30/90-day windows and the CSV export, so a founder does not have to assemble the story from the Growth page.
- **Funnels, retention, timelines and raw export.** `lib/analytics/product/insights.ts` adds ordered funnels (session or visitor scope), cohort retention, a session timeline and previous-window comparison. `GET /api/projects/[id]/analytics` and `GET /api/businesses/[businessId]/analytics` expose them, plus an owner-scoped CSV export.
- **SDK 1.1.1** adds `atai.analytics.funnel()`, `.retention()`, `.timeline()` and `.query()`, and carries the new event fields (`utm`, `firstTouch`, `geo`, `revenue`, `scrollDepth`, `form`, `rageClick`, `deadClick`, `clickPosition`).
- **Deliberately out of scope:** chat/message conversation analytics, GPC/consent-manager integration, a data-deletion API and real-time streaming.

### Changed — SDK 1.1.1 and a credential-free brief

- **`@atai-group/sdk` 1.1.1** adds `Atai.fromEnv()` / `isConfigured()` (lazy construction), opt-in retries with `Retry-After`, per-request timeouts, `AbortSignal`, and normalized `AtaiError` metadata (`capability`, `operation`, `requestId`, `isRetryable`).
- **Health matches the wire payload.** `/api/runtime/v1/health` returns `{ ok, data }`; `health.check()` normalizes it and exposes `key.status` / `key.lastUsedAt`.
- **Analytics correlation:** `atai.analytics.identify()`, `events[].userId`, `events[].eventId` and batch `idempotencyKey`; the browser snippet gains a queue bootstrap and `identify(user.id)`.
- **Calendar matches the Runtime API:** `listBookings({ limit, status })` and `createBooking({ start, eventTypeId?, attendee })`; the old title/startTime/endTime shape never matched the Cal.com mapper.
- **The connection brief never carries a credential.** `POST /api/…/integration-guide` returns the one-time key in JSON for `CopyField`; the markdown uses a placeholder. Re-issuing revokes the previous key.
- **End-user consent is the founder's responsibility, and the copy says so.** The privacy policy, terms, integration brief and SDK docs state that the application owner must provide the privacy notice and obtain any consent or lawful basis before the snippet or SDK collects data, and that Atai does not obtain or verify it. `optOut()`/`optIn()` and DNT remain technical controls, not a consent manager.
- **Docs corrected:** the claim that "there is no browser-safe key type" is replaced with the runtime-vs-publishable distinction across the SDK page, developer pages, tours, README and runtime docs.

### Added — Product analytics, end to end

- **SDK `1.1.0`** adds `atai.analytics.track()` and `atai.analytics.summary()`, with conversion vs custom events, page/click/journey detail, time on page, devices, referrers and direct traffic.
- **Publishable keys are write-only.** `RuntimeAuthContext` carries the key `kind`; the runtime allows a publishable key to call only `analytics`/`track` and refuses every other operation with `runtime_capability_not_allowed` (403), whatever its scopes.
- **One analytics read model.** The SDK summary and the Growth panel both use `summariseProduct`, so sessions, page views, bounce rate, median visit, journeys, clicks, referrers and conversions cannot disagree.
- **The browser snippet reports more, without extra code:** same-origin referrers count as direct, active time is sent once per page (not duplicated by `pagehide`), and `window.ataiAnalytics.conversion()` / `.track()` record browser-side events.
- **The Growth panel shows median visit, direct traffic, conversions and custom events**, alongside the existing pages, journeys, clicks and devices.
- **The SDK brief and public docs** document the analytics capability, the two key types, the conversion event shape and the 1.1.0 install requirement.

### Added — Verified claims stay true, and support can release one

- **Daily re-verification** (`lib/domain/recheck.ts`, `GET /api/admin/domains/recheck`): verified businesses are re-checked oldest-first, at most once per 20h, 25 per run. A failed check raises attention; only three consecutive failures expire the claim, and the sweep never releases a claim by itself.
- **Claim-expiry emails** (`lib/domain/claim-notices.ts`, `GET /api/admin/domains/claim-notices`): one reminder inside the last 48h of an unverified claim, one notice if it expired. `expiredUnverified` keeps the notice away from releases the founder performed. The deadline is now visible in the domain card.
- **Admin → Business claims** (`/admin/domains/claims`): who holds each connected business, with an audited support release (operator + reason in the record's history). `scripts/release-business-claim.ts` now shares the same service.
- **Connect-journey analytics** (`lib/analytics/connect-funnel.ts`): started → submitted → read → verified → completed, plus `connect_claim_blocked` with the blocking state. No hostname, URL, project id or email is sent.

### Changed

- Verification tokens are encrypted at rest (AES-256-GCM, key from `AUTH_SECRET` or `DOMAIN_TOKEN_KEY`). Legacy plaintext rows still read.
- Security headers in `next.config.mjs` (`X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`, COOP, HSTS) and a report-only CSP.
- CI now runs `pnpm lint` between typecheck and tests.
- `package-lock.json` removed: `pnpm` is the only package manager.
- Repository root cleaned: implementation reports moved to `docs/history/`, audits to `docs/audits/`, tracked build artifacts removed.
- Below-the-fold images load lazily with `decoding="async"`; removed the dead `tokensEqual` helper.

### Changed - Credit Ledger Migration

#### Migration to Unified Double-Entry Ledger System

**Summary:** The credit transaction system has been migrated from a legacy single-entry system (`credit_transactions` collection) to a unified double-entry ledger system (`credit_ledger` collection). This migration improves accounting accuracy, auditability, and enables better credit management features.

**Key Changes:**

1. **New Credit Ledger Collection**
   - All credit operations now use the `credit_ledger` collection
   - Double-entry accounting with `balanceBefore` and `balanceAfter` for every entry
   - Separate tracking of subscription and permanent credits
   - Enhanced transaction metadata and idempotency guarantees

2. **Centralized Credit Service**
   - All credit operations route through `lib/billing/credit-service.ts`
   - No direct database collection access for credit operations
   - Consistent idempotency handling across all operations
   - Proper error handling and logging

3. **Admin Ledger Viewer**
   - New admin UI at `/admin/ledger` for viewing credit transactions
   - Advanced filtering by user, credit type, transaction type, direction, and date range
   - Real-time updates every 15 seconds
   - CSV export functionality
   - Summary statistics (total entries, credits granted, debits charged)

4. **Enhanced Transactions UI**
   - Legacy transactions page updated to display ledger data
   - Visual distinction between credit (green, ↑) and debit (red, ↓) operations
   - Balance before/after display for transparency
   - Credit type badges (subscription vs permanent)

5. **Credit Consumption Order**
   - Subscription credits consumed first (oldest expiring first)
   - Permanent credits consumed second
   - Documented in `lib/billing/config.ts` as `CONSUMPTION_ORDER`

6. **Improved Idempotency**
   - All credit operations require idempotency keys
   - Duplicate operations safely return existing results
   - Prevents double-charging and duplicate grants

**Breaking Changes:**

- ❌ **Removed:** `creditTransactionsCol` function from `lib/db/collections.ts`
- ❌ **Removed:** `credit_transactions` collection (after Phase 6 cleanup)
- ✅ **Replaced with:** `creditLedgerCol` and credit-service functions

**Migration Notes:**

- The migration uses a clean cutover approach - no historical data migration
- Legacy `credit_transactions` collection is backed up before removal
- All code refactored to use `credit-service` instead of direct collection access
- Backward compatibility maintained for API response formats

**Database Changes:**

- **Added Collections:**
  - `credit_ledger` - Unified double-entry ledger
  
- **Removed Collections:**
  - `credit_transactions` - Legacy single-entry system (after cleanup)

- **New Indexes on credit_ledger:**
  - `{ id: 1 }` - Unique sparse index for entry IDs
  - `{ userId: 1, createdAt: -1 }` - User credit history queries
  - `{ userId: 1, creditType: 1, createdAt: -1 }` - Filtered user queries
  - `{ idempotencyKey: 1 }` - Unique idempotency guarantee
  - `{ transactionType: 1, createdAt: -1 }` - Admin reports and analytics
  - `{ referenceType: 1, referenceId: 1 }` - Reference lookups
  - `{ createdAt: -1 }` - Time-series queries
  - `{ creditType: 1, createdAt: -1 }` - Credit type filtering

**Refactored Files:**

- `lib/store/mongo-store.ts` - Delegates to credit-service
- `lib/referrals/referrals.ts` - Uses credit-service for grants
- `lib/infrastructure/service.ts` - Uses credit-service for build operations
- `lib/billing/topup-service.ts` - Uses credit-service for topups
- `lib/auth/users.ts` - Uses credit-service for signup bonuses
- `app/api/admin/users/[id]/route.ts` - Queries credit-ledger
- `app/api/admin/self-credits/route.ts` - Uses credit-service
- `app/api/admin/billing/user-billing/route.ts` - Queries credit-ledger
- `app/api/admin/billing/audit-log/route.ts` - Queries credit-ledger
- `app/api/admin/transactions/route.ts` - Reads from credit-ledger

**New Files:**

- `app/admin/ledger/page.tsx` - Admin ledger viewer UI
- `app/api/admin/ledger/route.ts` - Ledger query API endpoint
- `scripts/cleanup-credit-transactions.ts` - Database cleanup script
- `.kiro/specs/credit-ledger-migration/cleanup-execution-guide.md` - Cleanup documentation

**Documentation:**

- Enhanced JSDoc comments in `lib/billing/credit-service.ts`
- Migration operator guide in `.kiro/specs/credit-ledger-migration/`
- Cleanup execution guide with rollback procedures
- Updated README with credit consumption order

**Testing:**

- Unit tests for credit-service functions
- Integration tests for ledger API endpoints
- Property-based tests for correctness properties
- End-to-end tests for complete credit flows

**Rollback Procedure:**

If issues are discovered after cleanup, the `credit_transactions` collection can be restored from the backup file created during cleanup execution. See the cleanup execution guide for detailed rollback instructions.

**Related Specifications:**

- `.kiro/specs/credit-ledger-migration/requirements.md`
- `.kiro/specs/credit-ledger-migration/design.md`
- `.kiro/specs/credit-ledger-migration/tasks.md`

---

## [Previous Releases]

_Previous changelog entries would go here as the project evolves._
