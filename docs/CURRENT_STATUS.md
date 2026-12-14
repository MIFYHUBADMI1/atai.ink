# ✅ Current Implementation Status

**Last updated**: 2026-11-30
**App version**: 5.0.0
**Stage**: Active development, pre-launch (no production users assumed)
**Package manager**: `pnpm` only

This file describes what is actually shipped in the repository. It replaces the
September 2026 snapshot that described the product as "85% complete" and listed
code generation and deployment as blockers. Both of those are built and live in
the codebase.

---

## How to read this document

| Label | Meaning |
|-------|---------|
| **Implemented** | Code shipped, with tests where the area has them |
| **Gated** | Shipped but behind a feature flag, rollout, or plan entitlement |
| **Partial** | Works, with a stated limitation |
| **Not built** | Deliberately absent — do not promise it in copy |

The source of truth for product rules is [`AGENTS.md`](../AGENTS.md). This file is
the map; `AGENTS.md` is the detail.

---

## The product is three surfaces, not one pipeline

1. **Build** — start from an idea, a reference website, or a GitHub repository;
   Atai plans it, builds it, and publishes it.
2. **Connect** — connect a business that already runs (Cursor, Lovable, Bolt,
   Replit, v0, anything). Atai reads it, proves the domain, connects the app, and
   never rebuilds or redeploys it.
3. **Operate & grow** — an AI co-founder, coding-agent handoff, growth and
   analytics, SEO, money, applications, and teammates.

The build surface and the connected-business surface are intentionally isolated:
`app/business/**` never links into `/project/**` and vice versa, enforced by
`lib/connected-business/isolation.test.ts`.

---

## Implemented by area

### Accounts and authentication
- Email/password and Google sign-in; GitHub OAuth is also used to connect a
  repository or bind an identity to a signed-in account.
- JWT sessions in httpOnly cookies, session revocation, session policy.
- `requireUser()` refuses unverified accounts by default; a small allowlist of
  routes works before verification.
- Password policy is one async gate (`assertPasswordAcceptable`): 10–1,024
  characters plus a Have I Been Pwned k-anonymity check that fails open.
- Email verification link opens `ready` and waits for a click (email scanners do
  not burn the token). Resend has a 3-minute cooldown, 3 per 24h, then a 24h lock.
- Changing an email re-authenticates, uses a one-time token, marks the new address
  verified, revokes every session, and notifies the old address.
- Account deletion and re-authentication flows are implemented.

### Onboarding
- The mission asks the fork first: **build**, **import** (GitHub), or **connect**
  (`ONBOARDING_PATHS`, `components/onboarding/path-step.tsx`).
- `onboarding.path` is validated and stored; it is durable, and the mission does
  not reappear once onboarding is completed.
- Founder answers (role, revenue goal, customer scale, time, intent) are turned
  into a labelled context block for the first plan — they are context, not a
  survey.
- Paid plans are recorded only at checkout; the plan footer cannot claim a plan
  the account is not on.
- The connect journey also completes onboarding (`recordOnboardingActivation`).

### Project creation and planning
- `/new/idea`, `/new/website`, `/new/github`, `/new/existing`.
- GitHub is checked before a project row or charge exists (404/401/empty repo are
  refused); `default_branch`, privacy, and language are stored.
- A bounded, secret-free GitHub snapshot is read with the user's token, redacted,
  and added to the build context. Private repos work; public anonymous reads use
  `raw.githubusercontent.com`.
- A reused recent project is resumed, not returned dead.
- Two planning pipelines: **Standard** (single pass) and **Pro** (7 stages:
  understanding, research, planning, critique, repair, validation, sanitization),
  plus complexity classification.
- GitHub plan generation is charged through the same ledger as every other plan.

### Build, launch, and deployment
- Builds are launched on **Totalum** (`lib/integrations/totalum`); the generated
  app runs there. Atai itself is hosted on Vercel, but Vercel is **not** the build
  provider.
- Auto-launch after analysis, manual build route, and a launch-reconcile step so a
  timed-out acknowledgement is checked against Totalum before refunding.
- Build tiers: Simple 50,000 / Medium 75,000 / Complex 100,000 credits (defaults,
  admin-editable).
- Deployment cost: 500 credits per production deployment (default).
- Pipeline runs are registered with `after()` so a serverless host cannot freeze
  the run after the response is sent.
- Build recovery, follow-up edits, version history, export, fork, and visibility.

### Domains and hosting
- Free Atai subdomain and custom domains; domain changes are plan-gated and
  capacity is reserved before the provider runs.
- Domain claims: one business per hostname, canonical `www` handling, 72h
  reservations for unverified claims, unique partial index settles races.
- Ownership verification by meta tag or verification file; the file name is
  short and hashed. Verification refuses cross-site redirects.
- Daily re-check of verified domains, claim reminders/expiry notices, and audited
  support release.
- Verification tokens are encrypted at rest (AES-256-GCM).

### Connected business (ADR-8)
- `lib/business/` owns businesses, memberships, applications, and permissions;
  membership is the authorisation source of truth.
- Roles: owner, admin, marketer, developer, finance, viewer. Owner differs from
  admin only by `money.manage`. One owner per business (partial unique index).
- The operate workspace is `/business/[businessId]` with Overview, Applications,
  Co-founder reads, Growth, Builder, Plan, Money, Settings, Connection.
- Existing-business intake: website read (Firecrawl, cleaned and bounded), an
  assessment written by the founder's engine, three-step setup (assessment →
  domain proof → connection), and honest per-step completion.
- Connection truth requires a verified domain **and** a first authenticated call.
- Rollout is controlled at `/admin/connected-business` (`off | internal | all`);
  outside the rollout pages and APIs return 404.
- Migration is preflight → dry-run → apply → verify → rollback, with a guarded
  rollback that refuses to delete a business that has been used.
- Permanent deletion is owner-only, re-authenticated, and cascades in one order.
- Snapshot cache (`BusinessDataProvider`) hydrates one client slice and never
  bypasses authorisation.

### AI co-founder
- Dedicated workspace at `/cofounder`, one conversation per scope (account,
  project, or connected business). The server resolves the scope; the browser
  cannot choose another transcript.
- Reads the founder's onboarding, plan, and first site read as untrusted
  background. Never reads credentials.
- Tool registry with build-only vs operate-only tools; a business turn cannot
  propose a build, deploy, or plan-at-build.
- Streaming charges before the response starts, so an insufficient balance is a
  real 402; Stop keeps the partial reply.
- Settings are founder-narrowed: engine tier, persona, name, instructions,
  background notes, history depth, disabled tools.
- Pending actions require explicit approval; the approval path re-authorises.

### Coding agents (Builder)
- Providers: **Cursor** and **Lovable** direct dispatch; **GitHub, Replit, Bolt,
  v0, GitHub Copilot, Windsurf** receive a structured GitHub Issue.
- Cursor uses the founder's own API key (encrypted). Lovable uses the founder's
  own OAuth client over MCP (DCR only for localhost).
- Approval-first; **Autopilot** is opt-in per connection.
- Dispatch is an outbox (`builder_dispatch_jobs`) with a lease, retries, and a
  daily sweep; status polling refreshes runs. A completed run waits for the
  founder to accept the change.
- Costs: prompt 10 / task 25 credits (defaults), refunded on failure.
- Builder unlocks only after the domain is proved. Deleting a business removes
  its connections, tasks, events, jobs, and OAuth states.

### Growth, analytics, and SEO
- Growth overview is a discriminated union: measured (runtime) or unmeasured
  (external site). A site Atai does not host runs **no** metric query and shows an
  install step, never zeroes.
- Product analytics: dependency-free browser snippet plus key-authenticated
  server/SDK events, one normaliser, publishable keys forced to analytics scope
  **and refused at the runtime for every operation except `analytics.track`**,
  pure summary with a 20,000-event cap and `sampled` flag. The SDK `1.1.1`
  exposes `analytics.track()`, `summary()`, `funnel()`, `retention()`,
  `timeline()` and `query()`; the panel reports page views, sessions, bounce,
  median visit, journeys, clicks, devices, referrers, direct traffic, channels,
  campaigns, geography, revenue, forms, scroll, friction, intent, funnels,
  retention, custom events and conversions, with a raw CSV export. The
  dedicated `/business/<id>/analytics` workspace leads with the previous-window
  comparison, funnel, retention and recent sessions, then the full summary.
- SEO audit is a real paid crawl: 100 credits by default, charged before the
  crawl, refunded exactly on failure, and only against a proved/deployed address.
- Studio, ads, campaigns, competition research, resources, and lessons exist and
  are feature-gated per founder where noted.

### Billing, credits, and entitlements
- Money moves only in `lib/billing/credit-service.ts` and verified Dodo webhooks.
- Credit types: subscription (expiring) and permanent; oldest-first consumption.
- Ledger is idempotency-keyed and transactional; reversals debit exact grant
  buckets; refunds link to the grants they funded.
- Subscription grants, infrastructure lifecycle (fixed-duration, credit-funded),
  entitlement enforcement, resource reservations, and reconciliation are built.
- Commercial catalog is database-authoritative by default. An empty database is
  seeded from the code catalog, then customer pricing, billing, onboarding,
  checkout and runtime reads follow the active publication. `CATALOG_AUTHORITY=code`
  is the explicit opt-out; a database read failure fails checkout closed.
- Public billing config is one source for customer-facing numbers.
- Referral attribution uses a first-touch cookie; both sides are paid; bonuses are
  idempotent.

### Admin
- Pricing control centre, catalog authoring/activation, offers, Dodo products,
  reconciliation, credit integrity.
- Domain claims and releases, claim notices and recheck sweeps.
- Connected-business rollout, builder prompt audit, entitlement hold sweeps.
- Planning runs, infrastructure, runtime, users, feedback, feature requests,
  referrals, blog, lessons, resources.

### Help and guidance
- In-app `/docs` covers build, connect, co-founder, coding agents, growth,
  tours, publishing, credits, and more.
- Extended guides: `/docs/onboarding`, `/docs/runtime-api`,
  `/docs/database-manager`, `/docs/growth-marketing`, `/docs/troubleshooting`.
- Guided tours at `/tours` run on the real product; a tour never spends credits,
  charges money, publishes, or deletes.
- `llms.txt` / `llms-full.txt` provide machine-readable documentation.

### Other shipped surfaces
- Runtime API + `@atai-group/sdk` (capability router, keys, usage, health,
  first-party analytics).
- Database Manager, blog/content, lessons and learning paths, resources,
  feature requests, feedback with attachments, notifications, finances,
  referrals, explore/fork, competitions.

---

## Partial, gated, or deliberately limited

| Area | Status | Note |
|------|--------|------|
| Connected business | **Gated** | Rollout `off/internal/all`; outside it the surface answers 404 |
| Growth features | **Gated** | `seoAudit`, `studio`, `growthTasks`, `campaigns` are per-founder switches |
| Enterprise plan | **Sales-led** | `custom: true`, `purchaseState: "contact"`; not self-serve |
| Autonomous agents | **Launched** | `/agents`, `/agents/<id>`, `/business/<id>/agents` + `/api/agents/**`; five kinds (`start`/`scout`/`optimize`/`watch`/`brief`), manual/hourly/daily/weekly/custom schedules, plan-gated to Scale/Enterprise, read-only tools only, credit-charged runs (250 default) with refunds and per-agent daily budgets, shared findings/memory/snapshots/tasks/events (product analytics only with the founder's consent), high-severity finding and approval notifications, daily sweep plus request fast path, email/in-app report notifications, Markdown export, run comparison and 30-day share links, and the admin fleet view `/admin/agents`; `AUTONOMOUS_AGENTS_ENABLED=false` is the kill switch |
| Growth tasks | **Partial** | Tasks are tracked, not executed on a timer |
| Webhook downgrade | **Unused** | `applyWebhookDowngrade` exists but is not wired |
| Monthly credit grants | **Provisional** | `PROVISIONAL_MONTHLY_CREDITS` is explicitly placeholder data |
| Webhook recovery | **Manual** | Vercel Hobby rejects sub-daily crons; recovery is manual |
| Import path | **GitHub only** | No direct Lovable/Bolt/Replit/v0 import; export to GitHub or use connect |
| Product analytics | **Conditional** | Requires the app to report events; below 3 sessions Atai says so |
| SEO audit | **Conditional** | Only the proved domain or deployed URL; refuses otherwise |

---

## What is deliberately *not* claimed

- Atai does not rebuild, redeploy, or edit a connected business's existing code.
- Atai does not publish content or run ads on a founder's behalf.
- Atai does not claim remote control of handoff providers (Bolt, v0, Replit,
  Copilot, Windsurf); it writes a GitHub Issue.
- Explorer is planning-only: 0 production apps and 0 subdomains.
- A site Atai does not host is not measured until the snippet is installed.
- Atai does not guarantee income, customers, or business success.

---

## Current prices and costs (code defaults)

Plan prices (USD/month): Explorer 0, Starter 20, Premium Starter 89.99,
Growth 199.99, Scale 499.99, Enterprise contact. The single source is
`lib/billing/catalog/plans.ts`.

Monthly credit grants: Explorer 500, Starter 24,000, Premium Starter 117,000,
Growth 360,000, Scale 1,000,000, Enterprise negotiated. These are final.

Welcome bonus: 500 credits on verification (admin-editable).

Permanent packs: 100k / $99, 250k / $219, 500k / $389, 1M / $699, 5M / $3,199.

Action costs (defaults, admin-editable in `lib/billing/runtime-config.ts`):

| Action | Credits |
|--------|---------|
| Standard scrape / plan | 5 / 5 |
| Pro scrape / plan | 100 / 100 |
| Deep crawl (legacy / heavy) | 500 / 1,000 |
| Build (simple / medium / complex) | 50,000 / 75,000 / 100,000 |
| Production deployment | 500 |
| Connect a business (read + assessment) | 40 + 60 (engine surcharge added) |
| Co-founder chat message | 2 |
| Plan analysis | 10 |
| Auto-complete a section | 8 |
| SEO audit | 100 |
| Builder prompt / task | 10 / 25 |
| Fork (simple / medium / complex) | 15,000 / 45,000 / 50,000 |

Do not hardcode these in copy. Customer-facing surfaces read
`getPublicBillingConfig()`; internal defaults live in `runtime-config.ts` and
`lib/billing/config.ts`.

---

## Verification

```bash
npx tsc --noEmit
npx vitest run
npm run lint          # zero errors; remaining warnings are pre-existing debt
```

Real-database integration tests need a replica set:

```bash
scripts/test-replica-set.sh start
MONGODB_REPLICA_URI=... pnpm test:integration
```

Integration tests skip loudly without the URI and never count as passing. Lint
must report zero errors; CI runs typecheck → lint → tests → build.

---

## Where to go next

- Product rules and invariants: [`AGENTS.md`](../AGENTS.md)
- Monetisation invariants and open gaps:
  [`docs/audits/atai-monetization-engine-audit-2026-11-21.md`](audits/atai-monetization-engine-audit-2026-11-21.md)
- Connected-business readiness:
  [`docs/audits/connected-business-a-prime-5-production-readiness-audit-2026-11-23.md`](audits/connected-business-a-prime-5-production-readiness-audit-2026-11-23.md)
- Roadmap: [`NEXT_STEPS.md`](NEXT_STEPS.md)
- User-facing help: `/docs` in the running app
