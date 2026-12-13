# 📚 Atai — Documentation

**Last updated**: 2026-11-30
**App version**: 5.0.0
**Status**: Active development, pre-launch

This folder holds the **internal** engineering and product documentation. The
help pages end users read live in the app at **`/docs`**; several of those pages
are rendered from the markdown in this folder, so keep the user-facing files in
sync when behaviour changes.

---

## 🎯 The single most important thing to know

Atai is **not** an "85% complete app with no code generation". That snapshot is
obsolete.

The repository ships three surfaces:

1. **Build** — idea, reference website, or GitHub import → plan → build on
   Totalum → publish to a subdomain or custom domain.
2. **Connect** — connect a business that already runs, prove the domain, connect
   the app, and operate it without rebuilding it.
3. **Operate & grow** — AI co-founder, coding-agent handoff, growth and product
   analytics, SEO, money, applications, and teammates.

Billing, credits, entitlements, domains, auth security, admin tooling, guided
tours, and the runtime API are also implemented. See
[`CURRENT_STATUS.md`](CURRENT_STATUS.md) for the authoritative, area-by-area
status and the list of gated or partial features.

The product rules and invariants live in [`../AGENTS.md`](../AGENTS.md). Read it
before changing onboarding, billing, domains, connected business, or the
co-founder. This file is the index; `AGENTS.md` is the detail.

---

## 🚀 Read this first

| If you are… | Start here |
|-------------|-----------|
| New to the codebase | [`START_HERE.md`](START_HERE.md) |
| Asking "what works today?" | [`CURRENT_STATUS.md`](CURRENT_STATUS.md) |
| Asking "what's next?" | [`NEXT_STEPS.md`](NEXT_STEPS.md) |
| Looking for a rule or invariant | [`../AGENTS.md`](../AGENTS.md) |
| Editing user help copy | [`ONBOARDING_GUIDE.md`](ONBOARDING_GUIDE.md), [`TROUBLESHOOTING_USER.md`](TROUBLESHOOTING_USER.md) |
| Touching money | [`audits/atai-monetization-engine-audit-2026-11-21.md`](audits/atai-monetization-engine-audit-2026-11-21.md) |
| Touching connected business | [`runbooks/connected-business-migration.md`](runbooks/connected-business-migration.md) |
| Shipping a change | [`DEVELOPMENT_SETUP.md`](DEVELOPMENT_SETUP.md) |

---

## 🗂️ Documentation map

### Current — keep these accurate

| File | What it covers |
|------|----------------|
| [`START_HERE.md`](START_HERE.md) | Orientation: what Atai is, repo layout, key modules, how to run it |
| [`CURRENT_STATUS.md`](CURRENT_STATUS.md) | Area-by-area implementation status, gated features, prices, verification |
| [`NEXT_STEPS.md`](NEXT_STEPS.md) | Roadmap and open work |
| [`DEVELOPMENT_SETUP.md`](DEVELOPMENT_SETUP.md) | Local setup, environment variables, commands |
| [`ONBOARDING_GUIDE.md`](ONBOARDING_GUIDE.md) | User-facing end-to-end guide (renders `/docs/onboarding`) |
| [`TROUBLESHOOTING_USER.md`](TROUBLESHOOTING_USER.md) | User-facing symptom → cause → fix (renders `/docs/troubleshooting`) |
| [`GROWTH_MARKETING_PLAYBOOK.md`](GROWTH_MARKETING_PLAYBOOK.md) | User-facing growth playbook (renders `/docs/growth-marketing`) |
| [`DATABASE_MANAGER.md`](DATABASE_MANAGER.md) | User-facing Database Manager handbook (renders `/docs/database-manager`) |
| [`RUNTIME_API_SDK_KEYS.md`](RUNTIME_API_SDK_KEYS.md) | User-facing Runtime API, SDK, and API keys (renders `/docs/runtime-api`) |
| [`BLOG_WRITING_PLAYBOOK.md`](BLOG_WRITING_PLAYBOOK.md) | User-facing blog writing guide for Blog Studio (renders `/docs/blog-writing`) |
| [`PRODUCT_ANALYTICS_GUIDE.md`](PRODUCT_ANALYTICS_GUIDE.md) | User-facing analytics guide: four views, metrics, event model and screenshots (renders `/docs/analytics`) |
| [`implementation/atai-product-analytics.md`](implementation/atai-product-analytics.md) | Product analytics implementation note: browser snippet, collector, SDK 1.1.1, read model, Growth panel and annotated screenshots (renders `/docs/implementation/atai-product-analytics`; engineering note, noindex) |
| [`DEVELOPER_PORTAL_SETUP.md`](DEVELOPER_PORTAL_SETUP.md) | Developer portal and API key setup |
| [`runbooks/connected-business-migration.md`](runbooks/connected-business-migration.md) | Preflight → dry-run → apply → verify → rollback procedure |

### Architecture and subsystem references

| File | What it covers | Note |
|------|----------------|------|
| [`AI_PIPELINE.md`](AI_PIPELINE.md) | Analysis → spec → build pipeline | Older; verify against `lib/analysis` |
| [`SYSTEM_OVERVIEW.md`](SYSTEM_OVERVIEW.md) | Current high-level architecture | Reflects Totalum/Dodo and the three surfaces |
| [`DATABASE_SCHEMA.md`](DATABASE_SCHEMA.md) | MongoDB collections | Grown well beyond the original 15 collections |
| [`CREDIT_SYSTEM.md`](CREDIT_SYSTEM.md) | Credits, ledger, consumption | Superseded by `AGENTS.md` + `lib/billing` |
| [`RUNTIME_API_ARCHITECTURE.md`](RUNTIME_API_ARCHITECTURE.md) | Runtime API design | Current direction |
| [`RUNTIME_ROUTER.md`](RUNTIME_ROUTER.md) | Capability router and adapters | |
| [`RUNTIME_API_KEYS.md`](RUNTIME_API_KEYS.md) | API key model and scopes | |
| [`RUNTIME_AUTH.md`](RUNTIME_AUTH.md) | Runtime authentication | |
| [`PHASE_11_RUNTIME_CONTROL_CENTER_STATUS.md`](PHASE_11_RUNTIME_CONTROL_CENTER_STATUS.md) | Runtime control centre | |
| [`ATAI_PHASE2_ARCHITECTURE_DESIGN.md`](ATAI_PHASE2_ARCHITECTURE_DESIGN.md) | Phase 2 design | Historical reference |
| [`ATAI_PHASE2_REVISION.md`](ATAI_PHASE2_REVISION.md) | Phase 2 revision | Historical reference |
| [`ATAI_PHASE3_PRELAUNCH_CHECKLIST.md`](ATAI_PHASE3_PRELAUNCH_CHECKLIST.md) | Pre-launch checklist | Historical; re-verify items |
| [`ATAI_PRICING_PHASE1_READINESS_REPORT.md`](ATAI_PRICING_PHASE1_READINESS_REPORT.md) | Pricing readiness | Historical |
| [`KEY_FEATURES.md`](KEY_FEATURES.md) | Feature catalogue | Older; `CURRENT_STATUS.md` wins |
| [`WHAT_YOU_ALREADY_BUILT.md`](WHAT_YOU_ALREADY_BUILT.md) | Progress narrative | Historical |
| [`BUSINESS_STRATEGY.md`](BUSINESS_STRATEGY.md) | Strategy and positioning | Product context |
| [`WHY_THIS_WILL_WORK.md`](WHY_THIS_WILL_WORK.md) | Rationale | Product context |
| [`DONT_QUIT.md`](DONT_QUIT.md) | Founder note | Non-technical |

### Reports, audits, and history

- [`audits/`](audits/) — point-in-time audits (monetisation, security, connected
  business, guided tours, SEO, competitions, settings, full product).
- [`history/`](history/) — implementation reports for shipped phases (A6, A7.0–A7.5,
  public billing config).
- [`implementation/`](implementation/) — implementation notes.
- Root-level `*_AUDIT_REPORT.md`, `*_REDESIGN_REPORT.md`, `*_STATUS.md` — older
  reviews. Treat them as history unless `CURRENT_STATUS.md` says otherwise.

---

## 🧱 Stack at a glance

| Layer | Choice |
|-------|--------|
| Framework | Next.js (App Router) + React + TypeScript |
| Styling | Tailwind CSS + shadcn/ui primitives |
| Database | MongoDB (transactions used for money and business writes) |
| Auth | Custom JWT sessions, Google OAuth, GitHub OAuth for repo/identity linking |
| Build provider | **Totalum** (`lib/integrations/totalum`) |
| Website reading | Firecrawl |
| AI models | OpenRouter (engine tier per founder, admin-configurable) |
| Payments | **Dodo** (subscriptions, credit packs, webhooks) |
| Email | SMTP transport |
| Media | ImageKit (images are intentionally unoptimised in Next) |
| Hosting of Atai itself | Vercel (`vercel.json` daily crons) |
| Package manager | `pnpm` (lockfile committed; do not add `package-lock.json`) |

Built applications run on Totalum, not Vercel. Vercel hosts the Atai product.

---

## ⚡ Quick commands

```bash
pnpm install
pnpm dev
pnpm build
pnpm test              # vitest
pnpm lint              # eslint, flat config
npx tsc --noEmit
```

Real-database tests need a replica set:

```bash
scripts/test-replica-set.sh start
MONGODB_REPLICA_URI=... pnpm test:integration
```

CI runs typecheck → lint → tests → build. Lint must report **zero errors**;
remaining warnings are pre-existing `no-explicit-any` / `no-unused-vars` debt.

---

## 💰 Money rules (read before touching billing)

- Money moves only in `lib/billing/credit-service.ts` (grant / consume / reverse /
  expire) and `lib/billing/dodo-event-processing.ts` (verified webhooks).
- Never write a balance field directly. Never grant credits from a route.
- Plan prices and monthly grants are **code constants** in
  `lib/billing/entitlements/catalog.ts`; `PROVISIONAL_MONTHLY_CREDITS` is
  explicitly provisional.
- Customer-facing numbers come from `getPublicBillingConfig()`; runtime costs come
  from `lib/billing/runtime-config.ts` and are admin-editable.
- Refunds reverse the exact grant buckets that funded the payment; a grant with no
  bucket reference is refused rather than guessed.

---

## ✍️ Writing docs

- The **user-facing** source of truth is the in-app `/docs` experience
  (`components/docs-content.tsx`, `app/docs/*`) plus the markdown guides listed
  above. Do not promise a capability the code does not have.
- Name the real path: **connect** for a business that already runs, **import** for
  GitHub, **build** for a new idea or reference website.
- Never promise a direct Lovable/Bolt/Replit/v0 import — those use the connect
  path or export to GitHub.
- Do not describe Explorer as able to launch a production app.
- Do not claim remote control of handoff providers; Atai writes a GitHub Issue.
- Keep prices and grants out of prose unless they are read from config.

---

## 📍 Product context

**Atai** (Advanced Technologies and AI Enterprises) helps people start, run,
manage, and grow an online business with AI. It is not an app generator for its
own sake: planning, building, hosting, operating, and growth are one journey.

It does not promise income, customers, or business success.

- Production: `https://atai.ink`
- User help: `https://atai.ink/docs`
- Blog: `https://atai.ink/blog`
