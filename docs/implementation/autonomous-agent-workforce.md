# Autonomous agent workforce

Implementation notes for the coordinated AI workforce: five read-only agents that
share findings, propose tasks, remember what they learned, and run on a schedule.

## What the agents do

| Kind | Responsibility |
| --- | --- |
| `start` | Business foundations and launch readiness |
| `scout` | Market and opportunity intelligence |
| `optimize` | Performance and growth intelligence |
| `watch` | Continuous monitoring and change detection |
| `brief` | Cross-agent synthesis and coordination |

Every run is read-only. An agent may record a finding, refresh memory, capture a
metric snapshot or propose a task, but it cannot deploy, spend credits beyond its
run charge, change a plan or write to a connected app. `AGENT_KINDS` in
`lib/agents/labels.ts` is the one list the API enum, create dialog, plan maps and
icons follow.

## What they can read

`lib/agents/intelligence.ts` builds the business brief from the same authorised
sources the co-founder uses: the project/plan, connected-business records, the
website reading, the assessment, SEO audits, product analytics, growth data and
the business knowledge base. Credentials, secrets and customer PII are never
included.

Product analytics is the one source behind an explicit founder permission. The
flag lives on the anchor project (`analyticsConsent`, default off). The build
surface flips it on the Intelligence page; a connected business flips the same
flag from `AnalyticsConsentCard` on `/business/<id>/analytics` and
`/business/<id>/agents` through `PATCH /api/businesses/<id>/analytics-consent`. The write is owner-only
(`business.manage`) and is recorded against the owning account. Without it,
snapshots and the co-founder report no analytics rather than guessing.

## Entitlements

Agents remain **Scale and Enterprise only**. `PLAN_BASE.scale` and
`PLAN_BASE.enterprise` set `agents` and `availability.agents`; every lower plan
sets `NO_AGENTS` and `availability.agents: false`. `authorizeAgent(userId, kind)`
checks `useAgent` with the kind, so a per-kind admin change is enforced too. The
deployment flag `AUTONOMOUS_AGENTS_ENABLED=false` is the kill switch; it does not
grant access.

## Billing

- One run costs `getAgentCosts().runCost`, default **250 credits**, edited at
  `/admin/billing/configuration` → "Autonomous agents".
- The charge is idempotency-keyed on the run id (`agent_run_<runId>`), so a
  duplicated execution of one run bills once.
- A run that finally fails is refunded with `agent_run_<runId>_refund`. A retry
  reuses the same run and is not charged again; only a newly created run is a
  new charge.
- A refunded failure or cancellation is excluded from the daily credit budget
  (`billableCredits`), so it cannot block the next legitimate run. It still
  counts as an attempt for the daily run limit.
- Per-agent daily budgets (`maxRunsPerDay`, `maxCreditsPerDay`) are enforced by
  `assertWithinBudget` before a run is enqueued. An over-budget agent pauses
  instead of consuming credits in a loop.
- A shortfall is a normal `PLAN_LIMIT`/credit refusal; it never starts work.

## Scheduling

- `AGENT_SCHEDULES` is `manual | hourly | daily | weekly | custom`.
  `nextRunAtFor()` is the only scheduling rule; a custom interval is bounded to
  1–168 hours.
- The durable floor is the daily cron `GET /api/admin/agents/sweep`
  (`0 9 * * *` in `vercel.json`), which calls `runAgentSweep()`.
- Opening `/agents`, `/agents/<id>`, `/business/<id>/agents`, `GET /api/agents`,
  `GET /api/agents/<id>` or `GET /api/agents/reports` also runs the same claim
  in `after()`, so due work is recovered without waiting for the cron. The
  pages export `maxDuration = 300` so the post-response sweep is not cut short.
- A busy agent or a spent daily budget is a deferral, not a failure: the sweep
  keeps the advanced `nextRunAt`, records `lastError`, and does not pause.
- A queued, charged run is refunded when its project or business is deleted.
  `refundAgentRunCharge()` is shared by the failure path and cleanup, and a run
  that finishes after its business was deleted is refunded instead of writing
  findings, tasks or a snapshot.
- An unanswered task proposal expires after 7 days. `expireStaleTaskProposals()`
  runs in the sweep and marks it `cancelled` with an approval note, so the task
  list and inbox never offer an approval that can only fail.
- Vercel Hobby rejects sub-daily crons. An `hourly` schedule is therefore
  best-effort and the create dialog says so. Use an external scheduler or a
  request-time trigger if hourly reliability is required.
- A run is claimed with a lease (`leaseUntil`) and an `active` flag; a stale
  lease is recoverable. The claim also requires `active: true`, and a run that
  is claimed but held back by per-business concurrency returns its attempt
  (`$inc: { attempt: -1 }`), so waiting for a slot never burns a retry. `MAX_RUN_ATTEMPTS` is 2: a failed turn is retried once
  on the same run, then refunded and marked `failed`. A recurring agent also
  gets a future `nextRunAt`; a manual agent does not.
- `agent_sweeps` records every sweep (start, finish, counts, error) so the UI and
  `/admin/agents` can report the real scheduler state rather than an estimate.

## Shared findings, memory and tasks

- One agent of each kind per business is a unique index
  (`autonomous_agents_kind_unique`), not only a read-then-insert check.
- `agent_findings` is deduplicated per business by `normalizeFindingKey`. A
  repeated observation refreshes `lastSeenAt` and evidence instead of creating a
  duplicate.
- `agent_memory` stores bounded, labelled notes per business; `agent_snapshots`
  stores metric readings so a later run can report change.
- `agent_tasks` starts at `proposed` (a legacy `awaiting_approval` row is still
  accepted), then moves `approved → in_progress → completed` (or
  `rejected/cancelled/failed/expired`). `proposeTask` is the only creation path;
  `approveTask`/`rejectTask` record the decision.
- `agent_events` routes external events (deploy completed, SEO audit completed,
  analytics period, conversion threshold, availability failure, connection lost)
  to the agents whose responsibility matches. Deduplication, coalescing and
  rate limits prevent an execution storm.
- Producers are wired, not only modelled: a successful deployment
  (`status`/`deploy` routes), a finished SEO audit (`runSeoAuditRequest`) and a
  completed agent task call `notifyAgentEvent()` (`lib/agents/triggers.ts`).
  The event is written first, then the sweep is woken in the background, so the
  founder does not have to open Atai. The helper imports the service
  dynamically and swallows failures: an agent outage never fails a deploy or an
  audit.
- `agent_tasks_open_dedupe_unique` is a partial unique index over
  `(projectId, dedupeKey)` for every non-terminal status, so two agents
  finishing at once cannot propose the same task twice.
- `agent_runs.trace` is a bounded, secret-free record of what the agent read and
  which tools it called. Reports carry structured evidence and sources.
- Deleting a project or business removes every agent row (`lib/agents/cleanup.ts`).
  A run that finishes after that delete is cancelled and refunded instead of
  writing findings, tasks or a snapshot back for a business that no longer exists.

## Event producers

A product event wakes only the roles its routing table names, and only a fact
the product actually knows is emitted: `deployment_completed` (deploy/status),
`seo_audit_completed` (the shared SEO request path), `competitor_intelligence_available`
(a finished paid research snapshot), `business_connection_lost` (a domain
re-check that starts failing or expires) and `task_completed` (an executed
task). `analytics_period_ready`, `conversion_threshold_crossed` and
`site_unavailable` have no producer yet; do not invent one without a real
measurement behind it.

## Notifications

- Every completed run (`source: schedule | event | manual`) emails its owner
  when it finishes, if `agent.notifyByEmail` is on. The subject names the
  finding count, the agent and the business; the body carries the trigger, the
  summary, the counts, a severity-sorted findings preview with each detail, the
  first next step, and two links back to Atai (the exact run and the dashboard).
  A manual run is emailed too: the email is the pull-back surface, so closing
  the tab does not hide the result. The agent mail uses the orange Atai action
  accent, a three-stat summary, severity-labelled finding cards and a report
  CTA. `sendMail` uses SMTP when it is configured and the platform Resend
  adapter otherwise; both paths are best-effort and never fail the run.
- A final failure emails the same owner with the error, the trigger, whether the
  charge was refunded and what to do next. An intermediate retry stays silent;
  only the terminal outcome is announced.
- An agent that pauses itself for credits or plan sends one problem email on the
  transition (not on every sweep), pointing at billing for a credit pause.
- In-app, a failed background run becomes an `agentFailures` inbox item with the
  reason and a link to `?run=<id>`; a manual failure is not added because it is
  already on the screen the founder started it from. The run page shows the
  trigger badge and the stored error.
- Every send is best-effort: a mail failure is logged and never fails the run,
  and the per-agent email switch is respected for both reports and problems.
- The notification centre and bell preview add the latest five reports,
  high-severity findings, tasks waiting for approval, paused agents and failed
  background runs. A low-severity finding and a completed task are not
  interruptions. The inbox item is derived, not stored: resolving a finding,
  approving a task, resuming an agent or a later successful run removes it on
  the next read. Read/dismiss state stays client-side.

## Surfaces

- `/agents` — team overview, latest intelligence, work in progress, findings,
  tasks and recent activity.
- `/agents/[agentId]` — one agent's configuration, runs, reports and share link.
- `/business/<id>/agents` — the same team for a connected business. The owner
  starts an agent in place through `POST /api/businesses/<id>/agents`, which
  resolves the anchor and creates it for the owning account; a teammate reads
  the team but cannot create, run or approve. The anchor project id never
  reaches the browser.
- Dashboard — `AgentReportsCard` plus the notification inbox. High-severity
  findings and proposed/awaiting-approval tasks appear as actionable items and
  link to `/agents#finding-<id>` / `/agents#task-<id>`.
- `/admin/agents` — administrator fleet view: active/paused agents, run counts,
  queued/running/failed, credit consumption, average duration, retries, last
  sweep health, recent errors and operational alerts (a failed or stale sweep,
  a cluster of errors, paused agents). The API is `GET /api/admin/agents/overview`
  (`requireAdmin`) and returns counts, ids, timings and error strings only —
  never a prompt, report body or customer secret. `userId` / `projectId` narrow
  the view for tenant-scoped investigation.

## Troubleshooting

1. **Nothing runs.** Check `AUTONOMOUS_AGENTS_ENABLED`, then `/admin/cron` for the
   `agents.sweep` run and `agent_sweeps` for the last record.
2. **Runs fail.** Read `agent_runs.error` and `agent_runs.trace`; `/admin/agents`
   lists the recent errors. A model failure names the engine.
3. **A run is stuck.** `leaseUntil` in the past is reclaimed by the next sweep.
   `active: true` on an old run is cleared when the lease is reclaimed.
4. **Credits are short.** The refusal is a 402 with `{ required, available }`;
   top up or lower the agent's budget.
5. **Plan denied.** Agents are Scale/Enterprise only. The page renders a locked
   state with the server's reason; do not work around it in the UI.

## Adding a specialized agent

1. Add the kind to `AutonomousAgentKind` and `AGENT_KINDS`.
2. Add its label, description, icon and default objective in `lib/agents/labels.ts`.
3. Add its prompt and tool list in `lib/agents/registry.ts`.
4. Add the plan flags (`PLAN_BASE.*.agents`) and availability; only grant it to
   plans that should have it.
5. Add a `workforce`/`prompt` test and a plan-mapping assertion.
6. If it emits a new event or finding category, extend `events.ts` /
   `validation.ts` and the agent admin view.
