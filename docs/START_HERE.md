# 👋 START HERE — Atai Orientation

**Last updated**: 2026-11-30
**App version**: 5.0.0
**Status**: Active development, pre-launch

Welcome. This is the orientation guide for the Atai codebase. Read it once, then
use [`CURRENT_STATUS.md`](CURRENT_STATUS.md) for what works today and
[`../AGENTS.md`](../AGENTS.md) for the rules you must not break.

---

## What Atai is

Atai (Advanced Technologies and AI Enterprises) helps people start, run, manage,
and grow an online business with AI. It is **not** an app generator for its own
sake: planning, building, hosting, operating, and growth are one journey.

There are three ways in, and they are deliberately different products:

| Surface | Route | What happens |
|---------|-------|--------------|
| **Build** | `/new/idea`, `/new/website`, `/new/github` | Atai plans the business, builds the app on **Totalum**, and publishes it |
| **Connect** | `/new/existing` | Atai reads a business that already runs, proves the domain, connects the app, and **never rebuilds it** |
| **Operate & grow** | `/business/BUSINESS_ID`, `/cofounder`, `/tours` | Co-founder, coding agents, growth, analytics, SEO, money, applications, teammates |

A business built by Atai and a business connected to Atai are both businesses, but
they live on **separate surfaces that never link to each other**. That isolation is
tested (`lib/connected-business/isolation.test.ts`), not just remembered.

Atai does not promise income, customers, or business success.

---

## The 60-second version

1. A founder signs up, verifies their email, and completes a short mission.
2. The mission asks the fork first: **build**, **import** (GitHub), or **connect**.
3. Build: Atai writes a plan (Standard or Pro), builds it on Totalum, and publishes
   it to a free subdomain or a custom domain.
4. Connect: Atai reads the live site, writes an honest assessment, proves the
   domain, connects the app with a key, and opens an operate workspace.
5. Either way, the founder gets an AI co-founder, growth tools, analytics, and
   (for connected businesses) a Builder that hands work to a coding agent.
6. Credits pay for the work; Dodo handles subscriptions and packs.

---

## Documentation structure

### Current (trust these)

| File | Purpose |
|------|---------|
| [`START_HERE.md`](START_HERE.md) | This orientation |
| [`CURRENT_STATUS.md`](CURRENT_STATUS.md) | What is implemented, gated, partial, or deliberately absent |
| [`NEXT_STEPS.md`](NEXT_STEPS.md) | Roadmap and open work |
| [`DEVELOPMENT_SETUP.md`](DEVELOPMENT_SETUP.md) | Local setup and commands |
| [`ONBOARDING_GUIDE.md`](ONBOARDING_GUIDE.md) | End-to-end user guide (renders `/docs/onboarding`) |
| [`TROUBLESHOOTING_USER.md`](TROUBLESHOOTING_USER.md) | User symptom → cause → fix (renders `/docs/troubleshooting`) |
| [`GROWTH_MARKETING_PLAYBOOK.md`](GROWTH_MARKETING_PLAYBOOK.md) | Growth playbook (renders `/docs/growth-marketing`) |
| [`DATABASE_MANAGER.md`](DATABASE_MANAGER.md) | Database Manager handbook (renders `/docs/database-manager`) |
| [`RUNTIME_API_SDK_KEYS.md`](RUNTIME_API_SDK_KEYS.md) | Runtime API, SDK, keys (renders `/docs/runtime-api`) |
| [`runbooks/connected-business-migration.md`](runbooks/connected-business-migration.md) | Migration and rollback runbook |

### Reference and history

- `AI_PIPELINE.md`, `SYSTEM_OVERVIEW.md`, `DATABASE_SCHEMA.md`,
  `CREDIT_SYSTEM.md`, `RUNTIME_*.md`, `ATAI_PHASE*.md` — subsystem and phase
  references. Some are older than the code; verify against the source.
- `audits/` — point-in-time audits. Start with
  `audits/atai-monetization-engine-audit-2026-11-21.md` before touching money.
- `history/` — implementation reports for shipped phases.

> The old instruction to read `TECHNICAL_ARCHITECTURE.md`, `API_ENDPOINTS.md`,
> `TESTING_GUIDE.md`, or `DEPLOYMENT_GUIDE.md` is obsolete — those files do not
> exist. The current equivalents are `AGENTS.md`, `CURRENT_STATUS.md`,
> `DEVELOPMENT_SETUP.md`, and the runbooks.

---

## Repository layout

```
atai.ink/
├── app/                 # Next.js App Router
│   ├── (marketing)/     # public marketing pages
│   ├── dashboard/       # signed-in home
│   ├── new/             # idea, website, github, existing
│   ├── project/         # build surface (route group for build-only pages)
│   ├── business/        # connected-business operate surface
│   ├── cofounder/       # dedicated AI co-founder workspace
│   ├── tours/           # guided tours
│   ├── docs/            # in-app help pages
│   ├── admin/           # admin surfaces
│   └── api/             # route handlers
├── components/          # UI (onboarding, docs, business, cofounder, billing…)
├── lib/                 # domain logic (see key modules below)
├── public/              # static assets, analytics snippet
├── scripts/             # migrations, reconciliation, replica-set helper
├── test/                # integration tests
├── docs/                # this folder
├── vercel.json          # daily crons for Atai itself
└── package.json         # pnpm; Next.js; vitest; eslint flat config
```

---

## Key modules

### Identity and access
| Module | Responsibility |
|--------|----------------|
| `lib/auth/*` | Sessions, registration, verification, password policy, resend/change budgets |
| `lib/billing/entitlements/*` | Plan capability checks, access presentation, resource reservations |
| `lib/business/*` | Businesses, memberships, applications, permissions, access gate |
| `lib/connected-business/*` | Bridge between projects and businesses, anchor resolution, surface rules, co-founder scope, SEO target, builder |

### Onboarding and creation
| Module | Responsibility |
|--------|----------------|
| `lib/onboarding/*` | Mission state, path fork, profile, plan, founder context |
| `components/onboarding/*` | Mission UI (path, vision, plan, verify) |
| `lib/projects/create-project.ts` | GitHub pre-check, duplicate reuse, business claim, project creation |
| `lib/analysis/*` | Pipelines, prompt building, consistency, GitHub snapshot/context, launch reconcile |
| `lib/existing-business/*` | Website read, assessment, steps, domain, connection, reading preview |
| `lib/integrations/totalum/*` | Build/launch provider |
| `lib/integrations/firecrawl/*` | Website reading |

### Operate
| Module | Responsibility |
|--------|----------------|
| `lib/cofounder/*` | Agent turns, tool registry, conversation scope, settings, streaming |
| `lib/connected-business/builders/*` | Cursor/Lovable/handoff connections, prompts, tasks, dispatch, status |
| `lib/marketing/seo/*` | Paid SEO audit |
| `lib/analytics/product/*` | Event normalisation and pure summary |
| `lib/connected-business/growth.ts` | Growth view model (measured vs unmeasured) |
| `lib/tour/*` | Tour registry, engine, targets |

### Money
| Module | Responsibility |
|--------|----------------|
| `lib/billing/credit-service.ts` | The only grant / consume / reverse / expire path |
| `lib/billing/dodo-event-processing.ts` | Verified webhook → effects |
| `lib/billing/subscription-payment-grants.ts` | Link payments to the grants they funded |
| `lib/billing/credit-reconciliation.ts` | Detect and repair bucket/aggregate drift |
| `lib/billing/runtime-config.ts` | Admin-editable runtime costs |
| `lib/billing/public-config.ts` | One source for customer-facing numbers |
| `lib/billing/catalog/plans.ts` | The single source: plan prices, grants, caps and copy |
| `lib/billing/entitlements/catalog.ts` | Entitlement projection derived from the plan catalog |
| `lib/infrastructure/*` | Fixed-duration, credit-funded infrastructure plans |

### Domains and runtime
| Module | Responsibility |
|--------|----------------|
| `lib/domain/*` | Claims, verification, recheck, notices, token encryption, admin release |
| `lib/runtime/*` | Capability router, adapters, API keys, usage, health |
| `lib/db/*` | MongoDB client, collections, indexes, transactions, shutdown |

---

## Third-party services

| Service | Used for | Notes |
|---------|----------|-------|
| **Totalum** | Builds and hosting of generated apps | `lib/integrations/totalum`; production URL and custom domain come from here |
| **Dodo** | Subscriptions, credit packs, webhooks | Product ids from `DODO_*` env vars; checkout can create products on demand |
| **Firecrawl** | Website reads and SEO crawls | Cached reads are free and quoted as such |
| **OpenRouter** | AI models | Engine tier is per founder and admin-configurable |
| **GitHub** | Repo import, export, coding-agent handoff | OAuth can log in or link an identity to a signed-in account |
| **Google** | OAuth sign-in | |
| **SMTP** | Transactional email | Verification, security notices, claim notices |
| **ImageKit** | Media | Next images are intentionally unoptimised |
| **Have I Been Pwned** | Password breach check | k-anonymity; fails open if unreachable |
| **Vercel** | Hosting of **Atai itself** | Daily crons in `vercel.json`; not the build provider |

---

## Credits in one table

Defaults only — every runtime cost is admin-editable, and plan prices/grants are
code constants. Customer-facing copy must read config, not these numbers.

| Item | Default |
|------|---------|
| Welcome bonus | 500 credits on verification |
| Build (simple / medium / complex) | 50,000 / 75,000 / 100,000 |
| Production deployment | 500 |
| Connect a business | 40 read + 60 assessment (+ engine surcharge) |
| Co-founder chat message | 2 |
| Plan analysis | 10 |
| Auto-complete a section | 8 |
| SEO audit | 100 |
| Builder prompt / task | 10 / 25 |
| Fork (simple / medium / complex) | 15,000 / 45,000 / 50,000 |

Plans (USD/month): Explorer 0 · Starter 20 · Premium Starter 89.99 ·
Growth 199.99 · Scale 499.99 · Enterprise contact. Monthly grants are final and
defined in `lib/billing/catalog/plans.ts`.

Explorer is planning-only: 0 production apps, 0 subdomains.

---

## Run it

```bash
pnpm install
pnpm dev
pnpm build
pnpm test
pnpm lint
npx tsc --noEmit
```

Integration tests need a replica set:

```bash
scripts/test-replica-set.sh start
MONGODB_REPLICA_URI=... pnpm test:integration
```

`pnpm` is the only package manager. Do not add `package-lock.json`.

---

## Rules to internalise before your first change

1. **Ask the fork; never infer it.** Build, import, or connect is a stored choice.
2. **The build surface and the connect surface never link to each other.**
3. **Money moves in one place.** No direct balance writes, no grants from routes.
4. **Membership is the authorisation source of truth** for a business; `ownerId`
   is never consulted for access.
5. **A claim is taken before a project row or a credit**, and a business belongs to
   exactly one account.
6. **An unanswered state is loading, not empty.** Do not render "nothing here"
   before the request returns.
7. **A site Atai does not host is unmeasured, not zero.**
8. **Never promise a capability the code does not have** — especially a direct
   Lovable/Bolt/Replit/v0 import or remote control of a handoff provider.

---

## Suggested learning path

1. `AGENTS.md` — the product rules and invariants (long, but the real map).
2. `CURRENT_STATUS.md` — what is implemented and what is gated.
3. `app/` — follow one journey end to end: `/new/existing` → `/business/[id]`.
4. `lib/business` + `lib/connected-business` — the second product surface.
5. `lib/billing` — read `credit-service.ts` before any money-adjacent change.
6. `lib/analysis` + `lib/integrations/totalum` — how a build actually happens.
7. `lib/cofounder` + `lib/connected-business/builders` — the AI surfaces.

---

## Where to go next

- What works today: [`CURRENT_STATUS.md`](CURRENT_STATUS.md)
- What is planned: [`NEXT_STEPS.md`](NEXT_STEPS.md)
- How to run and test: [`DEVELOPMENT_SETUP.md`](DEVELOPMENT_SETUP.md)
- Product rules: [`../AGENTS.md`](../AGENTS.md)
- User help: `/docs` in the running app

Welcome aboard.
