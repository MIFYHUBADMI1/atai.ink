import Link from "next/link"
import { BarChart3, Code2, PlugZap, Search } from "lucide-react"

import { AnalyticsKpiGrid } from "@/components/connected-business/business-analytics"
import { Chip, SectionCard, StatTile } from "@/components/connected-business/page-ui"
import { ProviderLogo } from "@/components/connected-business/provider-logo"
import { buttonVariants } from "@/components/ui/button"
import {
  IMPLEMENTATION_STATUS_LABEL,
  IMPLEMENTATION_STATUS_TONE,
  PROVIDER_META,
} from "@/lib/connected-business/builders/provider-meta"
import type { BuilderDashboard } from "@/lib/connected-business/builders/service"
import type { ProductComparison } from "@/lib/analytics/product/insights"
import type { ProductSummary } from "@/lib/analytics/product/summary"
import type { SeoAuditDoc } from "@/lib/types/db"
import type { IntakeView } from "@/lib/existing-business/view"
import { formatTimestamp } from "@/lib/client/format"
import { cn } from "@/lib/utils"

/**
 * The Overview dashboard's four summary cards.
 *
 * Each card speaks the visual language of the page it summarises — the
 * analytics KPI grid, the SEO score dot and finding, the builder's provider
 * tiles and status chips, the connection's status and facts — so a founder
 * recognises the numbers and can open the full page for the detail. They are
 * presentational only: the page decides what a member may read.
 */

function scoreDotClass(score: number | null): string {
  if (score === null) return "bg-muted-foreground/40"
  if (score >= 80) return "bg-emerald-500"
  if (score >= 50) return "bg-amber-500"
  return "bg-red-500"
}

function OpenLink({ href, children }: { href: string; children: string }) {
  return (
    <Link href={href} className={buttonVariants({ variant: "outline", size: "sm" })}>
      {children}
    </Link>
  )
}

export function AnalyticsSummaryCard({
  summary,
  comparison,
  href,
}: {
  summary: ProductSummary
  comparison: ProductComparison | null
  href: string
}) {
  const hasVisits = summary.sessions > 0
  return (
    <SectionCard
      icon={BarChart3}
      title="Analytics"
      description="What visitors do on your site, measured from the snippet or the SDK."
      actions={<OpenLink href={href}>Open analytics</OpenLink>}
    >
      {hasVisits ? (
        <AnalyticsKpiGrid summary={summary} comparison={comparison} />
      ) : (
        <p className="text-sm leading-6 text-muted-foreground">
          No visits recorded yet — open Analytics to install the snippet and start measuring.{" "}
          <Link href={href} className="font-medium text-primary hover:underline">
            Set up Analytics
          </Link>
        </p>
      )}
    </SectionCard>
  )
}

export function SeoSummaryCard({
  audit,
  summary,
  enabled,
  pagesRead,
  assessedAt,
  href,
}: {
  audit: SeoAuditDoc | null
  summary: ProductSummary
  enabled: boolean
  pagesRead: number
  assessedAt?: number | null
  href: string
}) {
  const scoreValue =
    audit?.status === "completed" && audit.auditScore?.value != null ? audit.auditScore.value : null
  const scoreLabel = scoreValue === null ? "SEO score not measured yet" : `SEO score ${scoreValue}/100`
  const finding =
    typeof audit?.analysis?.mostCriticalFinding?.title === "string"
      ? audit.analysis.mostCriticalFinding.title
      : null

  return (
    <SectionCard
      icon={Search}
      title="SEO & conversion"
      description="The first read, the crawl and the AI report behind your growth plan."
      actions={<OpenLink href={href}>Open audit</OpenLink>}
    >
      {!enabled ? (
        <p className="text-sm leading-6 text-muted-foreground">
          The SEO and conversion audit is not enabled for this account yet.
        </p>
      ) : !audit ? (
        <p className="text-sm leading-6 text-muted-foreground">
          No audit yet — run the first read.{" "}
          <Link href={href} className="font-medium text-primary hover:underline">
            Run the audit
          </Link>
        </p>
      ) : (
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <div
              role="group"
              aria-label={scoreLabel}
              className="flex items-center gap-3 rounded-xl border border-border/80 bg-background/60 px-3 py-2"
            >
              <span className={cn("size-2.5 shrink-0 rounded-full", scoreDotClass(scoreValue))} aria-hidden />
              <div className="min-w-0">
                <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-muted-foreground">SEO health</p>
                {scoreValue === null ? (
                  <p className="text-sm leading-6 text-muted-foreground">No score yet</p>
                ) : (
                  <p className="text-xl font-semibold leading-none tabular-nums">
                    {scoreValue}
                    <span className="text-xs font-normal text-muted-foreground"> / 100</span>
                  </p>
                )}
              </div>
            </div>
            <Chip tone={audit.status === "completed" ? "success" : "danger"}>
              {audit.status === "completed" ? "Audit complete" : "Audit failed"}
            </Chip>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {pagesRead > 0 ? <Chip>{`${pagesRead} page${pagesRead === 1 ? "" : "s"} read`}</Chip> : null}
            {assessedAt ? <Chip>{`Assessed ${formatTimestamp(assessedAt, { dateStyle: "medium" })}`}</Chip> : null}
            <Chip tone={summary.sessions > 0 ? "primary" : "muted"}>
              {summary.sessions > 0 ? "Analytics reporting" : "Analytics not reporting yet"}
            </Chip>
          </div>

          {finding ? (
            <div className="rounded-2xl border border-amber-500/20 bg-amber-500/5 p-3">
              <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-amber-700 dark:text-amber-400">
                Most critical finding
              </p>
              <p className="mt-1 text-sm leading-6">{finding}</p>
            </div>
          ) : null}
        </div>
      )}
    </SectionCard>
  )
}

const IN_PROGRESS_STATUSES = new Set([
  "approved",
  "dispatching",
  "dispatched",
  "agent_working",
  "awaiting_input",
])

export function BuilderSummaryCard({
  dashboard,
  href,
}: {
  dashboard: BuilderDashboard | null
  href: string
}) {
  const connections = Array.isArray(dashboard?.connections) ? dashboard.connections : []
  const tasks = Array.isArray(dashboard?.tasks) ? dashboard.tasks : []
  const awaitingReview = tasks.filter(
    (task) => task.status === "awaiting_review" || task.status === "awaiting_change_review",
  ).length
  const inProgress = tasks.filter((task) => IN_PROGRESS_STATUSES.has(task.status)).length
  const completed = tasks.filter((task) => task.status === "completed").length
  const latest = tasks[0] ?? null
  const hasConnections = connections.length > 0

  return (
    <SectionCard
      icon={Code2}
      title="Coding agents"
      description="The agents your approved tasks are handed to, and where each task stands."
      actions={<OpenLink href={href}>{hasConnections ? "Open builder" : "Connect builder"}</OpenLink>}
    >
      {!dashboard ? (
        <p className="text-sm leading-6 text-muted-foreground">
          Builder status could not be loaded. Open the builder page to connect an agent or try again.
        </p>
      ) : !hasConnections ? (
        <p className="text-sm leading-6 text-muted-foreground">
          No coding agent connected — connect Cursor, Lovable, GitHub and more to hand off approved tasks.
        </p>
      ) : (
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap gap-2">
            {connections.map((connection) => (
              <div
                key={connection.id}
                className="flex min-w-0 items-center gap-2 rounded-xl border border-border/80 bg-card px-3 py-2"
              >
                <ProviderLogo provider={connection.provider} size="sm" />
                <span className="min-w-0 truncate text-sm font-medium">
                  {PROVIDER_META[connection.provider]?.label ?? connection.provider}
                </span>
              </div>
            ))}
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <StatTile label="Awaiting review" value={awaitingReview} tone="warning" />
            <StatTile label="In progress" value={inProgress} tone="primary" />
            <StatTile label="Completed" value={completed} tone="success" />
          </div>

          {latest ? (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-border/80 bg-card p-3">
              <div className="min-w-0">
                <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-muted-foreground">Latest task</p>
                <p className="mt-0.5 break-words text-sm font-medium">
                  {typeof latest.title === "string" ? latest.title : "Untitled task"}
                </p>
              </div>
              <Chip tone={IMPLEMENTATION_STATUS_TONE[latest.status]}>{IMPLEMENTATION_STATUS_LABEL[latest.status]}</Chip>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">No implementation tasks yet.</p>
          )}
        </div>
      )}
    </SectionCard>
  )
}

function ConnectionFact({
  label,
  value,
  tone = "muted",
}: {
  label: string
  value: string
  tone?: "muted" | "success" | "warning"
}) {
  return (
    <div className="min-w-0 rounded-xl border border-border/80 bg-card px-3 py-2.5">
      <dt className="font-mono text-[10px] uppercase tracking-[0.14em] text-muted-foreground">{label}</dt>
      <dd
        className={cn(
          "mt-1 truncate text-sm font-semibold tabular-nums",
          tone === "success" && "text-emerald-700 dark:text-emerald-400",
          tone === "warning" && "text-amber-700 dark:text-amber-400",
        )}
        title={value}
      >
        {value}
      </dd>
    </div>
  )
}

export function ConnectionSummaryCard({
  connection,
  domainVerified,
  pagesRead,
  hasAssessment,
  href,
}: {
  connection: IntakeView["connection"]
  domainVerified: boolean
  pagesRead: number
  hasAssessment: boolean
  href: string
}) {
  return (
    <SectionCard
      icon={PlugZap}
      title="Connection"
      description="The key, the handshake and the live signal Atai works from."
      actions={<OpenLink href={href}>Open connection</OpenLink>}
    >
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <Chip tone={connection.status === "verified" ? "success" : "warning"}>{connection.label}</Chip>
          {hasAssessment ? <Chip tone="primary">First read ready</Chip> : null}
          {pagesRead > 0 ? (
            <span className="text-xs text-muted-foreground">
              {pagesRead} page{pagesRead === 1 ? "" : "s"} read
            </span>
          ) : null}
        </div>

        <dl className="grid grid-cols-2 gap-2 sm:gap-3">
          <ConnectionFact
            label="Domain proof"
            value={domainVerified ? "Verified" : "Pending"}
            tone={domainVerified ? "success" : "warning"}
          />
          <ConnectionFact
            label="First call"
            value={connection.firstSeenAt ? formatTimestamp(connection.firstSeenAt, { dateStyle: "medium" }) : "—"}
          />
          <ConnectionFact
            label="Last call"
            value={connection.lastSeenAt ? formatTimestamp(connection.lastSeenAt, { dateStyle: "medium" }) : "—"}
          />
          <ConnectionFact
            label="Key issued"
            value={connection.guideIssuedAt ? "Yes" : "No"}
            tone={connection.guideIssuedAt ? "success" : "muted"}
          />
        </dl>
      </div>
    </SectionCard>
  )
}
