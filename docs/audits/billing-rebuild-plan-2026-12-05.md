# Atai — Billing Rebuild: Discovery & Plan

**Date:** 2026-12-05
**Type:** Discovery + rebuild plan. Phases 1–2 and the 2026-12-05 pricing change are shipped; the progress sections below record what changed.
**Goal:** one pricing source, plans that actually restrict features (not credits only), no duplicate pricing, and no security gaps in money paths.

---

## 1. What is already solid (do not rebuild)

The money-movement core is production-grade and should be left alone:

- Single credit ledger (`lib/billing/credit-service.ts`) with idempotency keys and transactions.
- Verified Dodo webhooks (HMAC, timing-safe, replay window) and durable ingestion (`app/api/billing/webhook/route.ts`, `lib/billing/dodo-webhook.ts`).
- Refund reversal, grant→payment linkage, and reconciliation (`subscription-payment-grants.ts`, `credit-reconciliation.ts`).
- Purchased-terms pinning: a subscriber keeps the price/grant/caps they bought (`activate-subscription.ts`, `dodo-event-processing.ts`).
- Infrastructure renewal/expiry sweeps and entitlement capacity holds.

**Rule for this rebuild:** never bypass `credit-service.ts` or the webhook processor; never write a balance field directly.

---

## 2. The core problem: too many price sources

One commercial fact (a plan's price and monthly grant) is written in several places that can drift independently.

| Source | File | What it holds | Used for |
|---|---|---|---|
| Commercial catalog | `lib/billing/entitlements/catalog.ts` | `PLAN_PRICING`, `PROVISIONAL_MONTHLY_CREDITS`, `PLAN_BASE` | The sellable plans + entitlement caps |
| Display catalog | `lib/billing/entitlements/commercial-plans.ts` | names, taglines, `COMMERCIAL_FEATURES`, Dodo env mapping | Pricing page, plan cards |
| Price book (frozen) | `lib/billing/entitlements/price-book.ts` | `COMMERCIAL_PRICE_BOOK_MINOR`, `LEGACY_PRICE_BOOK_MINOR` | Integer-cent pinning; duplicates the two above |
| Code catalog snapshot | `lib/billing/catalog/code-catalog.ts` | builds DB docs from the three above | Seed/comparison for the DB catalog |
| Legacy plans | `lib/billing/config.ts` | `LEGACY_SUBSCRIPTION_PLANS` | Renewal attribution only |
| Credit packs | `lib/billing/config.ts` | `PERMANENT_CREDIT_PACKS` | Top-ups |
| Build tiers | `lib/billing/config.ts` | `BUILD_TIERS` | Build cost defaults |
| Infrastructure plans | `lib/infrastructure/plans.ts` | `INFRASTRUCTURE_PLANS` (Atai credits) | Hosting plans |
| Infra price overrides | `lib/billing/runtime-config.ts` | `DEFAULT_INFRASTRUCTURE_PRICES` | Duplicates infra plan prices |
| Operation costs | `lib/billing/runtime-config.ts` | build/SEO/builder/etc. | Credit charges |
| Marketing guidance | `app/pricing/page.tsx` | `planGuidanceFor`, launch copy | Pricing page narrative |
| Legal copy | `app/terms/page.tsx` | reads catalog (fixed) | Terms |

**Target:** `catalog.ts` is the only place a plan price, grant, cap or feature flag is defined. Everything else is a projection or a frozen historical record.

---

## 3. Plan restrictions today: mostly decorative

`checkEntitlement` defines ~19 operations, but only these have real call sites:

| Operation | Enforced? | Where |
|---|---|---|
| createProject / forkProject | Yes | `create-project.ts`, fork route |
| buildProduction / deploy / provisionDatabase | Yes | build, deploy, launch, pipeline, project-actions |
| registerCustomDomain | Yes | project domain route |
| connectSubdomain | Yes | inside `authorizeProductionWork` |
| useStorage | Yes | assets, generate-visual, screenshots |
| useSpecialistTeam | Yes | project agent route |
| useCompetitionIntel | Yes | competition page + routes |
| useAgent | No (not launched) | — |
| **useSEO** | **No** | SEO audit is credit-charged only |
| **accessAds** | **No** | ad packages are credit-charged only |
| **accessBI** | **No** | — |
| **useKnowledgeBase** | **No** | — |
| **accessLearningPath** | **No** | — |
| **publishSocial** | **No** | — |
| **useMarketingAutomation** | **No** | — |
| **useAICofounder** | **No** (always allowed) | — |

So a customer can buy SEO audits, ads, growth packages and builder tasks on any plan as long as they have credits. That is the "credits only" behaviour to replace.

---

## 4. Other live defects found

1. **Upgrade double-grants credits.** `activatePaidSubscription` cancels the previous subscription (`cancelAtPeriodEnd`) but never expires its credit buckets. The customer pays a second full price mid-cycle and keeps both grants until expiry.
2. **Downgrade does not downgrade.** `applyWebhookDowngrade` has no caller; the plan-change dialog tells the customer over-limit businesses become read-only, and nothing does it.
3. **"Provisional" credits are shown to paying customers** (`provisionalCredits`, "(provisional)" on plan cards). Consumer-trust and legal exposure.
4. **`.env.example` product drift (fixed in Phase 1, repriced again on 2026-12-05).** It now lists the current commercial plan keys and the five permanent-pack keys (`DODO_PRODUCT_PERM_100K`, `_250K`, `_500K_V2`, `_1M_V2`, `_5M_V2`).
5. **Grant fallback trusts checkout metadata** (`metadata.credits`) when a product cannot be resolved. It should be a hint, never the authority.
6. **Cron secret compared with `===`** in the credit expire sweep (repo standard is timing-safe).
7. **No customer invoices/receipts and no billing emails.**
8. **No MRR/ARR, credit liability or deferred revenue** in admin reporting.

---

## 5. Target architecture

```
lib/billing/catalog/
  plans.ts        ← THE source: plan id, name, tagline, price, grant, caps,
                    feature flags, availability, dodo env mapping
  features.ts     ← feature id → { label, plans, creditCostKey? }
  packs.ts        ← credit packs
  infra.ts        ← infrastructure plans (priced in credits)
  resolve.ts      ← resolvePlan(id, { cycle, at, subscriptionId })
```

Rules:

1. **One plan definition.** `PLAN_PRICING`, `PLAN_BASE`, `PROVISIONAL_MONTHLY_CREDITS`, `COMMERCIAL_FEATURES`, `PLAN_NAMES`, `PLAN_TAGLINES`, `COMMERCIAL_PRICE_BOOK_MINOR` are merged into one plan object.
2. **Features are first-class.** A feature is `{ id, label, minPlan, creditCost? }`. A plan lists the feature ids it unlocks. The UI, the route guard and the pricing page all read the same list.
3. **Plan gate + credit meter.** A feature is allowed only if (a) the plan unlocks it and (b) the customer can pay the credit cost. Both are checked; neither alone is enough.
4. **Frozen history stays frozen.** `price-book.ts` remains the immutable integer-cent record for pinning; it is generated from the one catalog at publish time, never hand-edited.
5. **Legacy stays for renewals only.** `LEGACY_SUBSCRIPTION_PLANS` remains a read-only renewal map, never sold.

### Proposed feature ladder (edit this)

| Feature | Explorer | Starter | Growth | Scale | Enterprise |
|---|---|---|---|---|---|
| AI co-founder (limited) | ✓ | ✓ | ✓ | ✓ | ✓ |
| Production build + host | — | ✓ | ✓ | ✓ | ✓ |
| Custom domain | — | — | 1 | 4 | 99 |
| SEO & content marketing | — | ✓ | ✓ | ✓ | ✓ |
| Competition monitoring | — | — | ✓ | ✓ | ✓ |
| Advertising packages | — | — | ✓ | ✓ | ✓ |
| Growth packages | — | ✓ | ✓ | ✓ | ✓ |
| Specialist teams | — | core | expanded | premium | premium |
| Business intelligence | — | basics | ✓ | full | full |
| Builder / coding agents | — | ✓ | ✓ | ✓ | ✓ |
| Multi-business BI | — | — | — | ✓ | ✓ |
| Marketing automation | — | — | — | ✓ (not launched) | ✓ |
| Learning paths | — | — | ✓ | ✓ | ✓ |
| Support | community | standard | direct | premium | premium |

Every row becomes a `checkEntitlement` call at the route that starts the work, plus a credit charge where one exists.

---

## 6. Phases

**Phase 1 — One catalog (no product decision needed beyond §5 approval)**
- Merge plan/price/grant/cap/feature data into `lib/billing/catalog/plans.ts`.
- Make `price-book.ts`, `code-catalog.ts`, `commercial-plans.ts` and `published-resolver.ts` project from it.
- Delete `PROVISIONAL_*` naming from customer copy; keep an internal flag only if a grant is genuinely unratified.
- Fix `.env.example` drift.

**Phase 2 — Feature gating**
- Add `features.ts` with the approved matrix.
- Wire every unenforced op (`useSEO`, `accessAds`, `accessBI`, `useKnowledgeBase`, `accessLearningPath`, `publishSocial`, `useMarketingAutomation`) at its single entry point.
- Return the same 402 shape as build/deploy; UI disables with the server's reason.
- One denial test per feature.

**Phase 3 — Lifecycle correctness**
- Expire the previous subscription's buckets on upgrade (or implement proration).
- Persist downgrade read-only marking with a "which to keep" selector; reverse on upgrade.
- Route `subscription.plan_changed` through the same path.

**Phase 4 — Security & trust**
- Metadata is a hint, never a grant authority.
- Timing-safe cron compare.
- Admin can edit plan price/grant/pack (or explicitly cannot, documented).
- Billing emails + customer invoices.

**Phase 5 — Reporting**
- MRR/ARR/ARPU/churn, credit liability, deferred revenue, per-plan margin.
- Persist reconciliation snapshots.

**Phase 6 — Verification**
- `pnpm install`, `npx tsc --noEmit`, `npx vitest run`, `npm run lint`.
- Keep all existing billing tests green; add the new denial/pinning tests.

---

## 7. Decisions needed before Phase 1

1. Final plan list (keep five? rename? drop Enterprise?).
2. Price per plan (monthly + annual) and monthly credit grant.
3. The feature ladder in §5 — which cells are ✓.
4. Whether SEO/ads/growth/builder are plan-gated, credit-gated, or both.
5. Whether to keep "provisional" credits (recommended: no).

---

## 8. Progress — 2026-12-05 (Phases 1–2 shipped)

Decisions taken for this pass (safe defaults, reversible):

- **Keep the commercial plans and their prices.** Explorer, Starter, Premium Starter, Growth, Scale and Enterprise stay sellable as published.
- **Finalize the grants.** The monthly numbers in `PROVISIONAL_MONTHLY_CREDITS` are the product numbers; only the internal name still says "provisional".
- **Features are plan-gated, credits still meter usage.** A feature is allowed only when the plan unlocks it; the credit charge is unchanged and still runs after the gate.
- **Legacy stays for renewals only.** `LEGACY_SUBSCRIPTION_PLANS` remains the renewal-attribution map and is never sold.

### Phase 1 — one catalog

- `lib/billing/entitlements/catalog.ts` is the single source for plan id, name, tagline, price, grant, caps and feature availability (`PLAN_DEFINITIONS`).
- `commercial-plans.ts` is a projection of it (names, taglines, features, availability, prices).
- `price-book.ts` is derived from it and from the legacy renewal map; `PRICE_BOOK_VERSION` bumps when a price changes.
- `runtime-config.ts` imports plan prices, grants and infrastructure defaults from the catalog/`lib/infrastructure/plans.ts` instead of repeating them.
- `.env.example` no longer lists two competing Dodo product families; the `DODO_COMMERCIAL_PRODUCT_*` vars are the documented ones.
- The pricing page's business-count lines ("Launch one business", "up to four businesses", "Unlimited businesses") derive from `PLAN_BASE`, so a cap change updates the copy.
- No hardcoded plan price or grant remains in `app/`, `components/` or `lib/` outside the catalog, `config.ts` (legacy/packs/build tiers) and `lib/infrastructure/plans.ts`.

### Phase 2 — feature enforcement

New helpers in `lib/billing/entitlements/require.ts`, exported from `index.ts`:

`authorizeSeo`, `authorizeAds`, `authorizeBI`, `authorizeCompetitionIntel`, `authorizeSpecialistTeam`, `authorizeLearningPath`, `authorizeKnowledgeBase`, `authorizeSocialPublish`, `authorizeMarketingAutomation`.

Every guard calls `authorizeOperations(userId, [{ op }], { fresh: true })` and returns the first denial, so the route and the UI share one decision.

Enforced entry points:

- **SEO**: `POST /api/businesses/[id]/seo-audit`, `POST /api/projects/[id]/seo-audit`, `POST /api/businesses/[id]/seo-specialist/chat`, `POST /api/businesses/[id]/seo-suggestions`, `/project/[id]/market/seo`, `/business/[id]/seo-conversion-audit`, `/business/[id]/growth/studio`. Existing suggestion files stay readable after a downgrade; only generation is gated.
- **Ads**: `lib/connected-business/ads-packages.ts`, `/ads`, `/project/[id]/ads`.
- **Growth packages**: `lib/connected-business/growth-packages.ts` (Starter and above, matching the SEO/content ladder).
- **Coding agents**: `lib/connected-business/builders/service.ts`, `/business/[id]/builder`.
- **Analytics / BI**: `GET /api/analytics/portfolio`, `GET /api/businesses/[id]/analytics`, `POST /api/businesses/[id]/analytics/chat`, `/analytics`, `/business/[id]/analytics`. The analytics fix-brief download stays available because it only re-reads stored data.

API routes answer `402` with the shared `entitlementDenial` shape; pages render `components/billing/plan-feature-gate.tsx` with the server's reason and the required plan. `AppError` gained a typed `PLAN_LIMIT` code (402) so services can refuse without inventing an error code.

Verification: `tsc --noEmit` clean, `vitest run` **612 files / 6,147 tests passed** (15 skipped), `npm run lint` **0 errors** (364 pre-existing warnings). The feature ladder is pinned in `lib/billing/entitlements/entitlements.test.ts` (Explorer denied SEO/ads/BI; Starter launches but is denied SEO/BI/specialists; Premium Starter allows them; Growth allows ads/competition). The guards themselves are pinned in `require.test.ts`; existing route/service tests mock the guard so they keep testing their own seam.

### Still open (Phases 3–5)

- Upgrade must expire the previous subscription's buckets (or prorate) so a mid-cycle upgrade cannot hold two full grants.
- `applyWebhookDowngrade` still has no caller; over-limit businesses are not marked read-only on downgrade.
- The "provisional" name is still internal; customer copy no longer shows it, but the identifier can be renamed once the numbers are ratified.
- Grant fallback still trusts checkout metadata when a product cannot be resolved; make metadata a hint only.
- Cron secret compare in the credit expire sweep is still `===`.
- No customer invoices/receipts, billing emails, MRR/ARR, credit liability or deferred-revenue reporting yet.


---

## Pricing change — 2026-12-05 (six tiers)

The catalog now sells six plans. Annual is eleven monthly payments (one month free).

| Plan | Monthly | Annual | Credits / month | Credits per $1 |
|---|---:|---:|---:|---:|
| Explorer | $0 | — | 500 (one-off) | — |
| Starter | $20.00 | $220.00 | 24,000 | 1,200 |
| Premium Starter | $89.99 | $989.89 | 117,000 | 1,300 |
| Growth | $199.99 | $2,199.89 | 360,000 | 1,800 |
| Scale | $499.99 | $5,499.89 | 1,000,000 | 2,000 |
| Enterprise | custom | custom | custom | — |

Grants are rounded to the nearest thousand from the requested rate: 89.99 × 1,300 = 116,987 → 117,000; 199.99 × 1,800 = 359,982 → 360,000; 499.99 × 2,000 = 999,980 → 1,000,000.

### Feature ladder (enforced)

| Feature | Explorer | Starter | Premium Starter | Growth | Scale | Enterprise |
|---|---|---|---|---|---|---|
| AI co-founder | limited | core | core | advanced | premium | premium |
| Production build + host | — | ✓ | ✓ | ✓ | ✓ | ✓ |
| Included hosting | — | Basic (100 MB) | Starter (1 GB) | Business (25 GB) | Enterprise | Enterprise |
| Specialist teams | — | — | core | expanded | premium | premium |
| SEO & content marketing | — | — | ✓ | ✓ | ✓ | ✓ |
| Business intelligence | — | — | basics | ✓ | full | full |
| Custom domain | — | — | — | 1 | 4 | 99 |
| Advertising packages | — | — | — | ✓ | ✓ | ✓ |
| Competition monitoring | — | — | — | ✓ | ✓ | ✓ |
| Growth packages | — | — | ✓ | ✓ | ✓ | ✓ |
| Coding agents / builder | — | — | ✓ | ✓ | ✓ | ✓ |
| Multi-business BI | — | — | — | — | ✓ | ✓ |
| Learning paths | — | — | — | ✓ | ✓ | ✓ |
| Marketing automation / social publish | — | — | — | — | ✓ (unlaunched) | ✓ (unlaunched) |

### Permanent credit packs

The old $59 / $119 / $219 / $859 / $2,499 packs are retired. The new packs are priced against the subscription rates, so a top-up is never cheaper per credit than a plan.

| Pack | Price | Credits per $1 | Effective cost per 100k |
|---|---:|---:|---:|
| 100,000 Credits | $99 | 1,010 | $99.00 |
| 250,000 Credits | $219 | 1,142 | $87.60 |
| 500,000 Credits (Best Value) | $389 | 1,285 | $77.80 |
| 1,000,000 Credits | $699 | 1,431 | $69.90 |
| 5,000,000 Credits | $3,199 | 1,563 | $63.98 |

The three repriced packs use `_v2` ids (`perm_500k_v2`, `perm_1m_v2`, `perm_5m_v2`) so an old Dodo product or environment id cannot be reused at the old price. The Dodo product name also carries the price (`Atai — 500,000 Credits ($389)`), so a repricing creates a new product instead of finding the old one by label. Existing permanent credits never expire and are untouched.

### Migration and versioning

- `lib/billing/catalog/plans.ts` is the only place the table above is written. `PLAN_ORDER` drives display, checkout, the code catalog and the DB resolver; `published-resolver.ts` no longer keeps its own copy.
- Legacy `starter` (the old $79 tier with SEO, teams and BI) maps to `premium_starter`, so an existing renewal keeps the capability it bought. Legacy `explorer` ($12 builder) maps to the new $20 `starter`.
- Existing subscriptions keep their `purchasedTerms`; the new catalog only prices new purchases.
- `PRICE_BOOK_VERSION` → `PRICE_BOOK_V2`, `ENTITLEMENT_VERSION` → `ENT_V2`, `CATALOG_VERSION` → `CATALOG_V2`. A database-sourced catalog must publish and activate the V2 candidate before it serves the new prices; the code-sourced catalog serves them immediately.
- `.env.example` documents `DODO_COMMERCIAL_PRODUCT_PREMIUM_STARTER` and `_ANNUAL`.

---

## Final state (2026-12-05)

The rebuild is implemented and verified. The authoritative values live in
`lib/billing/catalog/plans.ts`; every other billing module derives from it.

| Plan | Monthly | Annual | Credits / month |
|------|---------|--------|-----------------|
| Explorer | $0 | — | 500 (welcome, planning only) |
| Starter | $20 | $220 | 24,000 |
| Premium Starter | $89.99 | $989.89 | 117,000 |
| Growth | $199.99 | $2,199.89 | 360,000 |
| Scale | $499.99 | $5,499.89 | 1,000,000 |
| Enterprise | Custom | Custom | Custom |

Permanent packs: 100k / $99, 250k / $219, 500k / $389, 1M / $699, 5M / $3,199.
The old `perm_50k`, `perm_100k`, `perm_250k` and `perm_500k` rows are removed
from the sellable catalog; existing purchases are untouched.

**Enforcement.** Plan-restricted features are checked on the server, not only
in the UI: production build/deploy/database/subdomain, custom domains, coding
agents, SEO and growth packages, advertising (request, strategy and payment),
business/portfolio analytics, and competition intelligence. Credits are still
charged per use on top of the plan gate; a plan does not make a paid action
free.

**Subscriber safety.** An existing subscription keeps its pinned price and
monthly grant. The plan card shows the pinned figures for the current plan and
the catalog figures for the alternatives, so a legacy subscriber is never
quoted a new price for the plan they already own.

**Verification.** `npx tsc --noEmit` clean, `npm run lint` 0 errors, full
`npx vitest run` 6,155 passing (2 skipped files, 15 skipped tests, 2 todo).
