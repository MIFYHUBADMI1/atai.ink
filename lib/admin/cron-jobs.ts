export type CronCategory =
  | "Billing"
  | "Domains"
  | "Infrastructure"
  | "Builders"
  | "Notifications"
  | "Agents"
  | "Social"

export interface CronJobDefinition {
  /** Stable id stored on every run; never rename it without a migration. */
  id: string
  path: string
  name: string
  /** Cron expression from vercel.json. */
  schedule: string
  /** How often this job is supposed to run, used to detect a silent schedule. */
  expectedEveryMs: number
  category: CronCategory
  description: string
  /** The first thing an operator should open when this job fails. */
  whatToCheck: string
  adminHref: string
}

const HOUR = 60 * 60 * 1000
const DAY = 24 * HOUR

/**
 * Every scheduled job in vercel.json, in one place. The monitor page joins run
 * records to this registry, so a job with no runs still appears as "never run".
 * `cron-jobs.test.ts` fails if this list and vercel.json drift apart.
 */
export const CRON_JOBS: readonly CronJobDefinition[] = [
  {
    id: "billing.credits.expire",
    path: "/api/admin/billing/credits/expire-sweep",
    name: "Expire subscription credits",
    schedule: "50 5 * * *",
    expectedEveryMs: DAY,
    category: "Billing",
    description: "Removes subscription-credit buckets whose billing period has ended.",
    whatToCheck: "Open the ledger and check the last credit reversals. Confirm the database is reachable and no bucket is being removed twice.",
    adminHref: "/admin/ledger",
  },
  {
    id: "billing.annual-grants",
    path: "/api/admin/billing/entitlements/annual-sweep",
    name: "Annual grant sweep",
    schedule: "15 6 * * *",
    expectedEveryMs: DAY,
    category: "Billing",
    description: "Issues the monthly credit grants annual subscribers already paid for.",
    whatToCheck: "Open Subscriptions and find annual plans with a paid invoice. Check the grant ledger key for the missing month.",
    adminHref: "/admin/billing/subscriptions",
  },
  {
    id: "domains.recheck",
    path: "/api/admin/domains/recheck",
    name: "Recheck verified domains",
    schedule: "20 3 * * *",
    expectedEveryMs: DAY,
    category: "Domains",
    description: "Re-proves verified business domains and raises attention after a failed check.",
    whatToCheck: "Open Business claims. Inspect domains marked needsAttention, then check the verification file URL and DNS/TXT fetch.",
    adminHref: "/admin/domains/claims",
  },
  {
    id: "domains.claim-notices",
    path: "/api/admin/domains/claim-notices",
    name: "Claim expiry notices",
    schedule: "40 4 * * *",
    expectedEveryMs: DAY,
    category: "Domains",
    description: "Emails a reminder before an unverified claim expires, and a notice if it already did.",
    whatToCheck: "Check unverified claims near expiry and the email delivery records. A failed send leaves the flag unset so the next run retries.",
    adminHref: "/admin/domains/claims",
  },
  {
    id: "infrastructure.expire",
    path: "/api/admin/infrastructure/expire-sweep",
    name: "Expire infrastructure plans",
    schedule: "0 7 * * *",
    expectedEveryMs: DAY,
    category: "Infrastructure",
    description: "Downgrades paid infrastructure at its paid-through date and applies the Testing cap.",
    whatToCheck: "Open Infrastructure and find records with an expired paid-through date or syncStatus failed. Retry the Totalum cap update.",
    adminHref: "/admin/infrastructure",
  },
  {
    id: "billing.resource-holds",
    path: "/api/admin/billing/entitlements/resource-holds",
    name: "Release stale resource holds",
    schedule: "50 3 * * *",
    expectedEveryMs: DAY,
    category: "Billing",
    description: "Removes expired capacity locks and releases holds for deleted or already-persisted resources.",
    whatToCheck: "Run the route with ?dryRun=true first, then inspect resource holds and locks. Live storage holds must stay until their TTL.",
    adminHref: "/admin/billing/configuration",
  },
  {
    id: "infrastructure.renew",
    path: "/api/admin/infrastructure/billing-sweep",
    name: "Renew infrastructure plans",
    schedule: "30 6 * * *",
    expectedEveryMs: DAY,
    category: "Infrastructure",
    description: "Charges the next infrastructure period from Atai Credits, then refreshes storage usage.",
    whatToCheck: "Open Infrastructure and check past_due records, credit balances and the renewal ledger key. Renewal runs before expiry on purpose.",
    adminHref: "/admin/infrastructure",
  },
  {
    id: "builders.dispatch",
    path: "/api/admin/builders/dispatch-sweep",
    name: "Dispatch builder jobs",
    schedule: "0 8 * * *",
    expectedEveryMs: DAY,
    category: "Builders",
    description: "Claims queued coding-agent handoffs and sends them to Cursor or Lovable.",
    whatToCheck: "Open Builders and inspect queued tasks and provider connections. A provider credential or project selection is the usual cause.",
    adminHref: "/admin/builders",
  },
  {
    id: "builders.status",
    path: "/api/admin/builders/status-sweep",
    name: "Sync builder statuses",
    schedule: "15 8 * * *",
    expectedEveryMs: DAY,
    category: "Builders",
    description: "Refreshes running Cursor and Lovable tasks and moves completed work to change review.",
    whatToCheck: "Open Builders and inspect tasks stuck in agent_working or awaiting change review. Check the provider status response.",
    adminHref: "/admin/builders",
  },
  {
    id: "notifications.weekly-summary",
    path: "/api/admin/notifications/weekly-summary",
    name: "Weekly business summaries",
    schedule: "30 8 * * 1",
    expectedEveryMs: 7 * DAY,
    category: "Notifications",
    description: "Sends the Monday business summary to connected businesses.",
    whatToCheck: "Check notification deliveries and the email provider. A failed delivery should remain retryable.",
    adminHref: "/admin/connected-business",
  },
  {
    id: "notifications.low-credits",
    path: "/api/admin/notifications/low-credits",
    name: "Low-credit notifications",
    schedule: "45 8 * * *",
    expectedEveryMs: DAY,
    category: "Notifications",
    description: "Warns accounts whose available credits crossed the low-credit threshold.",
    whatToCheck: "Check low-credit delivery records and the threshold in billing configuration. Dedupe flags must be written after a successful send.",
    adminHref: "/admin/billing/configuration",
  },
  {
    id: "agents.sweep",
    path: "/api/admin/agents/sweep",
    name: "Autonomous agent sweep",
    schedule: "0 9 * * *",
    expectedEveryMs: DAY,
    category: "Agents",
    description: "Queues due autonomous agents and executes their read-only runs.",
    whatToCheck: "Open Agents and inspect paused agents for credits, plus failed runs and their reports. A plan downgrade also blocks new runs.",
    adminHref: "/agents",
  },
  {
    id: "social.status",
    path: "/api/admin/social/status-sweep",
    name: "Sync social post statuses",
    schedule: "45 8 * * *",
    expectedEveryMs: DAY,
    category: "Social",
    description: "Refreshes queued and scheduled social posts, retries deferred team deletions and settles missing posts.",
    whatToCheck: "Open Social publishing costs and the provider dashboard. Inspect posts stuck in queued/processing and workspaces marked delete_pending.",
    adminHref: "/admin/billing/configuration#social",
  },
] as const

export function cronJobById(id: string): CronJobDefinition | undefined {
  return CRON_JOBS.find((job) => job.id === id)
}

export function cronJobByPath(path: string): CronJobDefinition | undefined {
  return CRON_JOBS.find((job) => job.path === path)
}
