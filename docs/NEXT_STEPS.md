# 🎯 Next Steps & Roadmap

**Last updated**: 2026-11-30
**Status**: Open work, not a promise of dates

> **Correction to the previous version of this file:** code generation, GitHub
> integration, deployment, connected business, the co-founder, coding agents,
> growth, analytics, billing, and entitlements are **built**. Do not rebuild them.
> This roadmap starts from what is actually left. See
> [`CURRENT_STATUS.md`](CURRENT_STATUS.md) for the shipped state.

---

## How to use this file

- **Shipped** — do not re-implement; extend it.
- **Now** — needed before a public launch.
- **Next** — valuable, but not launch-blocking.
- **Not planned** — deliberate non-goals; do not promise them.

Every item names the module or audit that owns it, so the next person can start
without re-discovering the context.

---

## Shipped (do not rebuild)

- Build journeys: idea, reference website, GitHub import.
- Standard and Pro planning pipelines; complexity classification.
- Totalum launch, deployment, subdomains, custom domains, domain claims and
  verification.
- Connected business (ADR-8): businesses, members, applications, permissions,
  existing-business intake, operate workspace, migration and rollback.
- AI co-founder with scoped conversations, tools, approvals, streaming, settings.
- Coding-agent Builder: Cursor, Lovable, GitHub-issue handoff, outbox dispatch,
  autopilot, status sweeps.
- Growth, product analytics, SEO audit, Studio, ads, campaigns, competition.
- Credits, ledger, buckets, reversals, refunds, subscription grants,
  infrastructure lifecycle, entitlements, reservations, commercial catalog,
  offers, public billing config.
- Auth security: verified-account gate, password policy + HIBP, resend and
  change-email budgets, session revocation.
- Admin surfaces, guided tours, in-app docs, runtime API and SDK.

---

## Now (launch-blocking)

### 1. Ratify the credit grants and pricing
`PROVISIONAL_MONTHLY_CREDITS` in `lib/billing/entitlements/catalog.ts` is
explicitly placeholder data. The Phase 4 contribution-margin model must set the
real numbers before launch. Until then, do not present monthly grants as final.

**Owner**: billing. **Evidence**: `CURRENT_STATUS.md` "Current prices", the
monetisation audit.

### 2. Rehearse the connected-business migration on a replica set
The fake collections model transactions but do not prove driver retry, write
conflicts, or index builds. Run the full sequence against a real replica set
before touching production data:

```bash
npm run migrate:businesses:preflight
npm run migrate:businesses -- dry-run --run-id=<id>
npm run migrate:businesses -- apply --run-id=<id>
npm run migrate:businesses:verify
```

Then rehearse `rollback -- dry-run` and confirm the guarded rollback refuses an
in-use business.

**Owner**: connected business. **Evidence**:
`runbooks/connected-business-migration.md`.

### 3. Run the money reconciliation before launch
Legacy bucket/aggregate drift is detectable and repairable, but only after a dry
run:

```bash
scripts/reconcile-credit-balances.ts dry-run
scripts/reconcile-subscription-payments.ts dry-run
```

Apply only with an explicit actor and reason. A payment with no grant-bucket
reference must stay `unresolved` / `needs_review`, never guessed.

**Owner**: billing. **Evidence**: `lib/billing/credit-reconciliation.ts`,
`lib/billing/subscription-payment-grants.ts`.

### 4. Decide the connected-business rollout
The rollout is `off | internal | all` at `/admin/connected-business`. Plan the
staged move (internal → selected accounts → all) and write the support runbook for
claim disputes, domain release, and re-verification failures.

**Owner**: connected business. **Evidence**: `lib/business/flags.ts`,
`audits/connected-business-a-prime-5-production-readiness-audit-2026-11-23.md`.

### 5. Close the catalog operational gap
- Activation must stay explicit (preview → checksum → activate) and refuse
  Dodo-id, price, credit, or entitlement drift.
- Admin-created Dodo products are **not persisted**; checkout only finds them by
  exact name. Either persist the mapping or document the naming contract.
- `subscription_records.pricingVersion` / `entitlementVersion` point at versions
  that are written by a migration script, not by checkout activation. Decide
  whether activation should stamp them.

**Owner**: billing/catalog. **Evidence**:
`audits/atai-monetization-engine-audit-2026-11-21.md`, `history/phase-a7.*`.

### 6. Automate webhook recovery
Webhook recovery is manual only; the Vercel Hobby plan rejects sub-daily crons.
Either move to a plan that allows frequent crons, add an external scheduler, or
build a request-triggered recovery path.

**Owner**: billing/platform.

---

## Next (valuable, not launch-blocking)

### 7. Growth tasks: from tracked to executed
Growth tasks are stored and shown, but not executed on a timer. If the product
wants scheduled execution, add a worker/sweep with the same idempotency and
refund discipline as the builder outbox.

**Owner**: growth.

### 8. Autonomous agents — shipped
The workforce launched at `/agents`, `/agents/<id>` and `/business/<id>/agents`
with `/api/agents/**`, five read-only kinds (`start`, `scout`, `optimize`,
`watch`, `brief`), manual/hourly/daily/weekly/custom schedules, plan gating
(Scale/Enterprise), read-only tool filtering, credit-charged runs (250 default)
with refunds and per-agent daily budgets, and the `AUTONOMOUS_AGENTS_ENABLED`
kill switch. Runs share deduplicated findings, business memory, metric snapshots,
proposed/approved tasks and event routing; high-severity findings and approvals
reach the notification inbox, and `/admin/agents` gives operators fleet health
without exposing customer reports. A completed scheduled report can reach the
founder by email and the notification centre, and any report can be exported as
Markdown, compared with an earlier run, or shared through a 30-day read-only
link. The daily sweep is the durable floor; the `/agents` and reports GETs run the
same claim, so an hourly schedule is best-effort on a host that rejects sub-daily
crons. The create dialog shows the monthly cost estimate for the chosen schedule
(`runsPerMonth` / `monthlyCostEstimate`). Remaining work is an external scheduler
for hosts without a faster cron — not a launch decision.

**Owner**: product + platform.

### 9. `applyWebhookDowngrade`
The read-only over-limit marking path exists but is unused. Either wire it into
the downgrade flow or delete it so it does not look like a live control.

**Owner**: billing.

### 10. Integration test depth
Add real-database coverage for money reversals, connected-business transactions,
and domain-claim races. Keep each integration file on its own database; vitest
runs files in parallel.

**Owner**: platform.

### 11. Observability and alerts
The audits name failure modes that are currently logged, not alerted: assessment
parse failures, launch reconciliation timeouts, dispatch retries, domain re-check
failures, credit integrity drift. Turn the important ones into alerts.

**Owner**: platform.

### 12. Mobile and accessibility polish
The operate surface has explicit mobile rules (horizontal nav strip, `min-w-0` +
`break-all`, no fixed widths). Audit the remaining build surfaces against the same
rules.

**Owner**: frontend.

---

## Not planned (do not promise)

- A direct Lovable/Bolt/Replit/v0 **import** connector. Those founders use the
  connect path, or export to GitHub first.
- Remote control of handoff providers. Atai writes a GitHub Issue; it does not
  drive Bolt, v0, Replit, Copilot, or Windsurf.
- Hosting generated apps on Vercel. They run on Totalum.
- Rebuilding or redeploying a connected business's existing app.
- Publishing content or running ads automatically on a founder's behalf.
- A production launch on the Explorer plan (0 production apps, 0 subdomains).
- Exact analytics for a site that has not installed the snippet.

---

## Definition of launch-ready

- [ ] Monthly credit grants ratified and published from config
- [ ] Connected-business migration rehearsed on a replica set and verified
- [ ] Credit and subscription reconciliation dry runs clean (or repaired)
- [ ] Rollout decision recorded and support runbook written
- [ ] Catalog activation and Dodo product mapping documented
- [ ] Webhook recovery path decided
- [ ] `npx tsc --noEmit`, `npx vitest run`, `npm run lint`, `pnpm build` green
- [ ] CI green on the release commit
- [ ] Pricing/help copy reads config, not hardcoded numbers

---

## Verification

```bash
npx tsc --noEmit
npx vitest run
npm run lint
pnpm build
```

Integration tests need a replica set:

```bash
scripts/test-replica-set.sh start
MONGODB_REPLICA_URI=... pnpm test:integration
```

---

## Where to go next

- Shipped state: [`CURRENT_STATUS.md`](CURRENT_STATUS.md)
- Product rules: [`../AGENTS.md`](../AGENTS.md)
- Money audit: [`audits/atai-monetization-engine-audit-2026-11-21.md`](audits/atai-monetization-engine-audit-2026-11-21.md)
- Connected-business runbook: [`runbooks/connected-business-migration.md`](runbooks/connected-business-migration.md)
