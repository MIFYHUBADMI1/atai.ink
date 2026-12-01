# 🏗️ System Overview

**Last updated**: 2026-11-30
**Status**: Current architecture summary. The authoritative product rules and
invariants live in [`../AGENTS.md`](../AGENTS.md); area-by-area status lives in
[`CURRENT_STATUS.md`](CURRENT_STATUS.md).

> **Correction to the previous version of this file:** Atai is not only a
> website-cloning pipeline. Generated apps are built and hosted on **Totalum**
> (not Vercel), and payments run through **Dodo** (not Stripe). Vercel hosts the
> Atai product itself. This document replaces the older Vercel/Stripe model.

---

## What Atai does

Atai helps a founder start, run, and grow an online business with AI. There are
three surfaces, and they are deliberately separate:

| Surface | Entry | Outcome |
|---------|-------|---------|
| **Build** | `/new/idea`, `/new/website`, `/new/github` | A plan, a generated app on Totalum, and a published address |
| **Connect** | `/new/existing` | A live business read, a proved domain, a connected app, and an operate workspace — never rebuilt |
| **Operate & grow** | `/business/[id]`, `/cofounder`, `/tours` | Co-founder, coding agents, growth, analytics, SEO, money, applications, members |

A build project and a connected business are both businesses, but they never link
to each other. That isolation is enforced in code
(`lib/connected-business/isolation.test.ts`).

---

## High-level architecture

```
┌──────────────────────────────────────────────────────────────┐
│ Browser                                                      │
│  Next.js App Router (Server Components + Client Components)   │
│  Client store: one business snapshot slice, SWR for config    │
└───────────────────────────────┬──────────────────────────────┘
                                │ fetch / form actions
┌───────────────────────────────▼──────────────────────────────┐
│ Route handlers (app/api/**)                                  │
│  authenticate → validate → call a service                     │
│  never decide authorisation or money inline                   │
└───────────────────────────────┬──────────────────────────────┘
                                │
┌───────────────────────────────▼──────────────────────────────┐
│ Domain services (lib/**)                                     │
│  auth · onboarding · analysis · projects · business          │
│  connected-business · cofounder · builders · billing         │
│  domain · marketing/seo · analytics · runtime · tour         │
└───────┬───────────────┬───────────────┬──────────────────────┘
        │               │               │
   MongoDB        Totalum          Firecrawl / OpenRouter
   (transactions) (build + host)   (read + models)
        │
   Dodo (payments) · GitHub · SMTP · ImageKit · HIBP
```

### Boundaries that matter

- **Route handlers are thin.** They authenticate and validate; services make the
  decisions. This is why business routes can return 404/403 consistently.
- **Money moves in one place.** `lib/billing/credit-service.ts` for
  grant/consume/reverse/expire, `lib/billing/dodo-event-processing.ts` for verified
  webhooks. No route writes a balance.
- **Membership authorises a business.** `requireBusinessAccess` is called before
  the first write of every business operation; `ownerId` is never consulted.
- **Post-response work is registered with `after()`.** A serverless host freezes a
  promise after the response is sent; `lib/projects/pipeline-keepalive.ts` prevents
  a pipeline from dying on "analyzing".

---

## The build journey

```
Idea / reference URL / GitHub repo
        │
        ▼
Evidence (Firecrawl crawl, GitHub snapshot)
        │
        ▼
Planning
  Standard: single pass
  Pro: 7 stages — understand → research → plan → critique → repair
                  → validate → sanitize
        │
        ▼
Specification (pages, flows, data model, design system)
        │
        ▼
Totalum launch (auto or manual) + launch reconciliation
        │
        ▼
Deployment (free Atai subdomain or custom domain)
        │
        ▼
Operate: co-founder, growth, analytics, SEO, follow-up edits
```

Key properties:

- GitHub is checked **before** a project row or a charge exists.
- A bounded, secret-free snapshot is the source for private repos; a zipball URL
  is not enough.
- Non-JS/TS repositories are labelled behavioural reference, because the builder
  targets Next.js/React.
- A timed-out launch acknowledgement is reconciled against Totalum before a refund.
- Build tiers and deployment are credit-priced; prices are admin-editable.

---

## The connect journey

```
/new/existing (business you already run)
        │
        ▼
Website read (Firecrawl, cleaned and bounded)
        │
        ▼
Assessment written by the founder's engine
  (engine failure names the engine and offers a fix)
        │
        ▼
Domain proof (meta tag or verification file; cross-site redirects refused)
        │
        ▼
Connection key + first authenticated call
        │
        ▼
/business/[id] operate workspace
```

Key properties:

- A claim is taken **before** a project row or a credit, and one business belongs
  to exactly one Atai account.
- The address verified is the address the co-founder read; a different address is
  labelled as different.
- A proof settles one address, not the addresses beside it; unresolved claims are
  listed and must be proved or removed.
- A read is judged by what it shows: real page text, not only headings.
- A cached read is free and quoted as free.
- The connect journey completes onboarding and never reads a repository.

---

## The operate surface

- **AI co-founder** (`/cofounder`): one conversation per scope (account, project,
  business); build-only tools are hidden on the operate surface; streaming charges
  before headers; Stop keeps the partial reply.
- **Builder** (`/business/[id]/builder`): Cursor and Lovable direct dispatch;
  GitHub/Replit/Bolt/v0/Copilot/Windsurf via a structured GitHub Issue. Approval
  first, opt-in autopilot, outbox dispatch with retries and sweeps.
- **Growth**: priorities from the assessment, growth overview (measured vs
  unmeasured), Studio, ads, campaigns, competition research.
- **Analytics**: product events from a browser snippet, key-authenticated server
  calls, or the SDK (`analytics.track`, `summary`, `funnel`, `retention`,
  `timeline`, `query`); one normaliser, pure summary, publishable keys only in
  pages and only for `analytics.track`.
- **SEO audit**: a real paid crawl against a proved or deployed address.
- **Money**: plans, credit packs, usage, invoices, refunds.

---

## Data model (groups, not an exhaustive field list)

| Group | Collections (representative) |
|-------|------------------------------|
| Identity | `users`, sessions, verification tokens, password resets |
| Projects | `projects`, `build_runs`, `build_authorizations`, planning runs, events |
| Billing | `credit_ledger`, credit buckets, `payment_records`, `subscription_records`, catalog versions, holds/locks |
| Domains | `business_domains` (claims, verification, aliases) |
| Business | `businesses`, `business_members`, `connected_applications`, `business_rollout` |
| Co-founder | `cofounder_conversations`, `cofounder_pending_actions`, model tiers |
| Builder | `builder_connections`, builder tasks/events, `builder_dispatch_jobs`, OAuth states |
| Analytics | `analytics_events` (indexed by project/time/visitor) |
| Content | blog articles/categories/revisions/stats, lessons, resources |
| Growth & feedback | campaigns, content items, feedback, feature requests, referrals |
| Runtime | API keys, usage, request logs, infrastructure records |

The authoritative interfaces are in `lib/db/collections.ts`, `lib/db/runtime-collections.ts`,
`lib/db/ads-collections.ts`, and `lib/types/*`. An index predicate cannot use
`$exists: false`; use `field: null` to mean "missing or null".

---

## Deployment topology

```
Atai product
  Vercel (Next.js, security headers, report-only CSP, daily crons)
  MongoDB (transactions for money and business writes)

Generated apps
  Totalum (build + production URL + custom domain)

External services
  Firecrawl (reads/crawls), OpenRouter (models), Dodo (payments/webhooks),
  GitHub (repos/handoff), SMTP (email), ImageKit (media), HIBP (password check)
```

Vercel Hobby rejects sub-daily cron expressions, so frequent work is triggered by
a request or an external scheduler; the crons in `vercel.json` are daily fallbacks.

---

## Security posture

- `requireUser()` refuses unverified accounts by default.
- Password policy: 10+ characters plus HIBP k-anonymity (fails open on network
  failure, never skips length).
- Verification tokens, domain tokens, Cursor keys, and Lovable credentials are
  encrypted at rest.
- Domain verification refuses cross-site redirects; re-checks run daily.
- Security headers and a report-only CSP are set in `next.config.mjs`.
- Rate limits guard auth, business reads/writes, and runtime keys.
- API keys: publishable keys are analytics-only and safe in a page; secret keys
  never leave the server.

---

## Where to go next

- What works today: [`CURRENT_STATUS.md`](CURRENT_STATUS.md)
- Rules and invariants: [`../AGENTS.md`](../AGENTS.md)
- Money audit: [`audits/atai-monetization-engine-audit-2026-11-21.md`](audits/atai-monetization-engine-audit-2026-11-21.md)
- Connected-business runbook: [`runbooks/connected-business-migration.md`](runbooks/connected-business-migration.md)
- User help: `/docs`
