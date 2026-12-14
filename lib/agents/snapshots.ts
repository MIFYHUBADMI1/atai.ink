import "server-only"

import { ObjectId } from "mongodb"
import { agentMetricSnapshotsCol } from "@/lib/db/collections"
import { cryptoId } from "@/lib/store/id"
import { logger } from "@/lib/logging/logger"
import { getGrowthOverview } from "@/lib/marketing/growth-overview"
import { analyticsConsentEnabled } from "@/lib/analytics/consent"
import { getProductAnalytics } from "@/lib/analytics/product/service"
import { auditableSiteUrl } from "@/lib/connected-business/site-url"
import type { MirrorProject } from "@/lib/types/project"
import type {
  AgentFindingEvidence,
  AgentMetricSnapshotDoc,
  AgentReportFinding,
} from "@/lib/types/autonomous-agents"
import type { MeasuredFinding } from "./findings"

export type MetricUnit = "count" | "percent" | "currency"

export interface MetricDefinition {
  key: string
  label: string
  unit: MetricUnit
  /** Which direction is good for the business. */
  direction: "up_good" | "down_good"
  /** Percentage points for `percent`, percent change for the others. */
  threshold: number
  source: string
}

export const SNAPSHOT_METRICS: readonly MetricDefinition[] = [
  { key: "sessions", label: "Sessions", unit: "count", direction: "up_good", threshold: 20, source: "analytics" },
  { key: "visitors", label: "Visitors", unit: "count", direction: "up_good", threshold: 20, source: "analytics" },
  { key: "pageViews", label: "Page views", unit: "count", direction: "up_good", threshold: 25, source: "analytics" },
  { key: "bounceRate", label: "Bounce rate", unit: "percent", direction: "down_good", threshold: 10, source: "analytics" },
  { key: "conversions", label: "Conversions", unit: "count", direction: "up_good", threshold: 20, source: "analytics" },
  { key: "siteVisitors", label: "Site visitors", unit: "count", direction: "up_good", threshold: 20, source: "growth" },
  { key: "runtimeRequests", label: "Runtime requests", unit: "count", direction: "up_good", threshold: 30, source: "growth" },
  { key: "checkoutCalls", label: "Checkout calls", unit: "count", direction: "up_good", threshold: 25, source: "growth" },
  { key: "completedPayments", label: "Completed payments", unit: "count", direction: "up_good", threshold: 20, source: "growth" },
  { key: "appRevenue", label: "App revenue", unit: "currency", direction: "up_good", threshold: 20, source: "growth" },
]

const METRIC_BY_KEY = new Map(SNAPSHOT_METRICS.map((metric) => [metric.key, metric]))

export interface MetricChange {
  key: string
  label: string
  unit: MetricUnit
  before: number
  after: number
  delta: number
  deltaPct: number | null
  direction: "up" | "down" | "flat"
  good: boolean
  meaningful: boolean
  source: string
}

function round(value: number): number {
  return Math.round(value * 100) / 100
}

export function compareSnapshots(
  previous: AgentMetricSnapshotDoc | null,
  current: AgentMetricSnapshotDoc,
): MetricChange[] {
  if (!previous) return []
  const changes: MetricChange[] = []
  for (const definition of SNAPSHOT_METRICS) {
    const before = previous.metrics[definition.key]
    const after = current.metrics[definition.key]
    if (typeof before !== "number" || typeof after !== "number") continue
    const delta = after - before
    const deltaPct = before === 0 ? (after === 0 ? 0 : null) : round((delta / Math.abs(before)) * 100)
    const meaningful =
      definition.unit === "percent"
        ? Math.abs(delta) >= definition.threshold
        : (deltaPct !== null && Math.abs(deltaPct) >= definition.threshold) ||
          (before === 0 && after > 0)
    const direction = delta > 0 ? "up" : delta < 0 ? "down" : "flat"
    const good =
      definition.direction === "up_good" ? delta >= 0 : delta <= 0
    changes.push({
      key: definition.key,
      label: definition.label,
      unit: definition.unit,
      before,
      after,
      delta: round(delta),
      deltaPct,
      direction,
      good,
      meaningful,
      source: definition.source,
    })
  }
  return changes.sort((a, b) => Math.abs(b.deltaPct ?? 100) - Math.abs(a.deltaPct ?? 100))
}

export function formatMetricValue(value: number, unit: MetricUnit): string {
  if (unit === "percent") return `${round(value)}%`
  if (unit === "currency") return `$${value.toLocaleString(undefined, { maximumFractionDigits: 2 })}`
  return value.toLocaleString()
}

function severityForChange(change: MetricChange): AgentReportFinding["severity"] {
  const magnitude = change.unit === "percent" ? Math.abs(change.delta) : Math.abs(change.deltaPct ?? 0)
  const high = change.unit === "percent" ? 20 : 40
  const medium = change.unit === "percent" ? 10 : 20
  if (magnitude >= high) return "high"
  if (magnitude >= medium) return "medium"
  return "low"
}

/** Deterministic findings for meaningful metric deterioration. */
export function buildSnapshotFindings(changes: MetricChange[], now = Date.now()): MeasuredFinding[] {
  const findings: MeasuredFinding[] = []
  for (const change of changes) {
    if (!change.meaningful || change.good) continue
    const movement = change.direction === "down" ? "dropped" : "rose"
    const title = `${change.label} ${movement}`
    const deltaText =
      change.deltaPct === null ? "from zero" : `${change.deltaPct > 0 ? "+" : ""}${change.deltaPct}%`
    const evidence: AgentFindingEvidence[] = [
      {
        source: change.source,
        label: change.label,
        value: `${formatMetricValue(change.before, change.unit)} → ${formatMetricValue(change.after, change.unit)} (${deltaText})`,
        observedAt: now,
      },
    ]
    findings.push({
      title,
      detail: `${change.label} moved from ${formatMetricValue(change.before, change.unit)} to ${formatMetricValue(
        change.after,
        change.unit,
      )} (${deltaText}) between the previous reading and this one. This is outside the normal threshold for a 30-day window.`,
      severity: severityForChange(change),
      category:
        change.key === "bounceRate" || change.key === "conversions"
          ? "conversion"
          : change.key === "appRevenue" || change.key === "completedPayments"
            ? "revenue_risk"
            : "performance",
      evidence,
    })
  }
  return findings
}

export function buildSnapshotDigest(
  previous: AgentMetricSnapshotDoc | null,
  current: AgentMetricSnapshotDoc | null,
  changes: MetricChange[],
): string {
  if (!current) return "No metric snapshot could be captured for this run. Do not claim metrics changed."
  if (!previous) {
    const lines = ["MEASURED METRICS (first snapshot; there is no previous reading to compare):"]
    for (const definition of SNAPSHOT_METRICS) {
      const value = current.metrics[definition.key]
      if (typeof value === "number") lines.push(`- ${definition.label}: ${formatMetricValue(value, definition.unit)}`)
    }
    return lines.join("\n")
  }
  const lines = [
    `MEASURED METRIC COMPARISON (previous ${new Date(previous.capturedAt).toISOString()} → current ${new Date(
      current.capturedAt,
    ).toISOString()}):`,
  ]
  const meaningful = changes.filter((change) => change.meaningful)
  if (meaningful.length === 0) {
    lines.push("No metric moved beyond its normal threshold. Say that plainly.")
    return lines.join("\n")
  }
  for (const change of meaningful) {
    const deltaText =
      change.deltaPct === null ? "from zero" : `${change.deltaPct > 0 ? "+" : ""}${change.deltaPct}%`
    lines.push(
      `- ${change.label}: ${formatMetricValue(change.before, change.unit)} → ${formatMetricValue(
        change.after,
        change.unit,
      )} (${deltaText})${change.good ? "" : " — needs attention"}`,
    )
  }
  return lines.join("\n")
}

export async function latestSnapshot(
  projectId: string,
  before?: number,
): Promise<AgentMetricSnapshotDoc | null> {
  const filter: Record<string, unknown> = { projectId }
  if (typeof before === "number") filter.capturedAt = { $lt: before }
  const doc = (await (await agentMetricSnapshotsCol())
    .find(filter)
    .sort({ capturedAt: -1 })
    .limit(1)
    .next()) as unknown as AgentMetricSnapshotDoc | null
  return doc ?? null
}

async function growthMetrics(
  userId: string,
  project: MirrorProject,
): Promise<{ metrics: Record<string, number | null>; sources: Record<string, string> }> {
  const metrics: Record<string, number | null> = {}
  const sources: Record<string, string> = {}
  try {
    const connected = Boolean(project.businessId) || project.startingPoint === "existing_business"
    const overview = await getGrowthOverview({
      user: { id: userId },
      project,
      ...(connected ? { externalSite: { url: (await auditableSiteUrl(project))?.url } } : {}),
    })
    if (overview.measurement === "runtime") {
      const keys: Array<keyof typeof overview.metrics> = [
        "siteVisitors",
        "runtimeRequests",
        "checkoutCalls",
        "completedPayments",
        "appRevenue",
      ]
      for (const key of keys) {
        const metric = overview.metrics[key]
        const value = metric?.value
        metrics[key] = typeof value === "number" ? value : null
        if (typeof value === "number") sources[key] = "growth"
      }
    }
  } catch (error) {
    logger.warn("agents", "snapshot growth read failed", {
      projectId: project.id,
      message: error instanceof Error ? error.message : String(error),
    })
  }
  return { metrics, sources }
}

async function analyticsMetrics(
  project: MirrorProject,
): Promise<{ metrics: Record<string, number | null>; sources: Record<string, string> }> {
  const metrics: Record<string, number | null> = {}
  const sources: Record<string, string> = {}
  if (!analyticsConsentEnabled(project)) return { metrics, sources }
  try {
    const summary = await getProductAnalytics(project.id, 30)
    metrics.sessions = summary.sessions
    metrics.visitors = summary.visitors
    metrics.pageViews = summary.pageViews
    metrics.bounceRate = Math.round(summary.bounceRate * 1000) / 10
    metrics.conversions = summary.conversions.reduce((sum, conversion) => sum + conversion.count, 0)
    for (const key of Object.keys(metrics)) sources[key] = "analytics"
  } catch (error) {
    logger.warn("agents", "snapshot analytics read failed", {
      projectId: project.id,
      message: error instanceof Error ? error.message : String(error),
    })
  }
  return { metrics, sources }
}

/** Capture one numeric reading. Returns null when nothing was measurable, so a
 * report never implies a metric it could not read. */
export async function captureSnapshot(input: {
  userId: string
  project: MirrorProject
  runId: string
  agentId: string
  businessId?: string
  now?: number
}): Promise<AgentMetricSnapshotDoc | null> {
  const [growth, analytics] = await Promise.all([
    growthMetrics(input.userId, input.project),
    analyticsMetrics(input.project),
  ])
  const metrics = { ...growth.metrics, ...analytics.metrics }
  const sources = { ...growth.sources, ...analytics.sources }
  const measured = Object.values(metrics).filter((value): value is number => typeof value === "number")
  if (measured.length === 0) return null
  const now = input.now ?? Date.now()
  return {
    _id: new ObjectId(),
    id: `snapshot_${cryptoId()}`,
    userId: input.userId,
    projectId: input.project.id,
    ...(input.businessId ? { businessId: input.businessId } : {}),
    runId: input.runId,
    agentId: input.agentId,
    capturedAt: now,
    windowDays: 30,
    metrics,
    sources,
    createdAt: now,
  }
}

export function metricDefinition(key: string): MetricDefinition | undefined {
  return METRIC_BY_KEY.get(key)
}
