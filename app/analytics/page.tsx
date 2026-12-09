import type { Metadata } from "next"
import Link from "next/link"
import { redirect } from "next/navigation"
import { BarChart3, Download, Layers } from "lucide-react"

import { PlanFeatureGate } from "@/components/billing/plan-feature-gate"
import { PortfolioAnalyticsLive } from "@/components/analytics/portfolio-analytics-live"
import { MultiBusinessComparisonPanel } from "@/components/analytics/multi-business-comparison"
import { CustomerInsightsPanel } from "@/components/analytics/customer-insights"
import { Chip, SectionCard } from "@/components/connected-business/page-ui"
import { DashboardShell } from "@/components/dashboard/dashboard-shell"
import { buttonVariants } from "@/components/ui/button"
import { listAnalyticsApplications } from "@/lib/analytics/product/portfolio-applications"
import { getMultiBusinessComparison, getPortfolioAnalyticsBundle } from "@/lib/analytics/product/service"
import {
  MAX_COMPARISON_BUSINESSES,
  MIN_COMPARISON_BUSINESSES,
  defaultComparisonProjectIds,
  parseComparisonProjectIds,
} from "@/lib/analytics/product/multi-business"
import { parseFunnelSteps } from "@/lib/analytics/product/http"
import { defaultFunnel, parseAnalyticsWindow, parseRetention } from "@/lib/analytics/product/page-params"
import { getCurrentUser } from "@/lib/auth/session"
import {
  authorizeBI,
  authorizeCustomerInsights,
  authorizeMultiBusinessAnalytics,
  entitlementDenial,
} from "@/lib/billing/entitlements/require"
import { userHasRealBusiness } from "@/lib/dashboard/business-access"

export const metadata: Metadata = {
  title: "Analytics - Atai",
  description: "Every application's traffic, acquisition, conversion and friction in one portfolio view.",
}

export const dynamic = "force-dynamic"

function parseTimelineLimit(raw?: string): number {
  const value = Number(raw ?? 12)
  return Number.isFinite(value) ? Math.max(1, Math.min(25, Math.floor(value))) : 12
}

export default async function AnalyticsPage({
  searchParams,
}: {
  searchParams: Promise<{
    windowDays?: string
    funnel?: string
    retention?: string
    timeline?: string
    scope?: string
    compare?: string
    customerInsights?: string
  }>
}) {
  const user = await getCurrentUser()
  if (!user) redirect("/login?next=/analytics")
  if (!user.emailVerified) redirect("/verify-email-required?next=/analytics")
  if (!(await userHasRealBusiness(user.id))) {
    return (
      <DashboardShell title="Analytics">
        <div className="mx-auto flex w-full max-w-7xl flex-col gap-5 px-6 py-10 lg:px-10">
          <header className="flex flex-wrap items-end justify-between gap-3">
            <div className="min-w-0">
              <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">Analytics</h1>
              <p className="mt-1 max-w-2xl text-sm leading-6 text-muted-foreground">
                What visitors do across every application whose analytics is being recorded: sessions, paths, clicks,
                revenue and the friction worth fixing.
              </p>
            </div>
          </header>
          <SectionCard
            icon={BarChart3}
            title="Analytics unlocks when you have a business"
            description="Analytics is recorded per application. Build one, or connect a business that already runs, and its visits appear here."
          >
            <div className="flex flex-wrap items-center gap-2">
              <Link href="/new" className={buttonVariants({ size: "sm" })}>
                Build an application
              </Link>
              <Link href="/new/existing" className={buttonVariants({ variant: "outline", size: "sm" })}>
                Connect a business
              </Link>
            </div>
          </SectionCard>
        </div>
      </DashboardShell>
    )
  }

  const [biCheck, multiBusinessCheck, customerInsightsCheck] = await Promise.all([
    authorizeBI(user.id),
    authorizeMultiBusinessAnalytics(user.id),
    authorizeCustomerInsights(user.id),
  ])
  const planDenied = entitlementDenial(biCheck)
  const multiBusinessDenied = entitlementDenial(multiBusinessCheck)
  const customerInsightsDenied = entitlementDenial(customerInsightsCheck)
  const canCompare = !multiBusinessDenied
  if (planDenied) {
    return (
      <DashboardShell title="Analytics">
        <PlanFeatureGate
          title="Analytics is not included on this plan"
          description={planDenied.message}
          requiredPlan="Premium Starter"
        />
      </DashboardShell>
    )
  }

  const query = await searchParams
  const windowDays = parseAnalyticsWindow(query.windowDays)
  const retention = parseRetention(query.retention)
  const timelineLimit = parseTimelineLimit(query.timeline)
  const scope = query.scope === "visitor" ? "visitor" : "session"
  const funnelSteps = parseFunnelSteps(query.funnel ?? null) ?? undefined
  const applications = await listAnalyticsApplications(user.id)

  const bundle = await getPortfolioAnalyticsBundle(applications.projectIds, {
    windowDays,
    compare: true,
    funnelSteps,
    retention,
    timelineLimit,
    scope,
  })

  const requestedSelection = canCompare
    ? parseComparisonProjectIds(query.compare, applications.projectIds)
    : []
  const initialSelection = canCompare
    ? requestedSelection.length >= MIN_COMPARISON_BUSINESSES
      ? requestedSelection.slice(0, MAX_COMPARISON_BUSINESSES)
      : defaultComparisonProjectIds(applications.applications, bundle.byProject)
    : []
  const initialComparison =
    canCompare && initialSelection.length >= MIN_COMPARISON_BUSINESSES
      ? await getMultiBusinessComparison(initialSelection, { windowDays }).catch(() => null)
      : null

  const effectiveFunnel = funnelSteps ?? defaultFunnel(bundle.summary)
  const liveParams = new URLSearchParams({
    windowDays: String(windowDays),
    funnel: effectiveFunnel.map((step) => `${step.type}:${step.value}`).join(","),
    retention: `${retention.unit}:${retention.periods}`,
    timeline: String(timelineLimit),
    scope,
  })
  const liveEndpoint = `/api/analytics/portfolio?${liveParams.toString()}`
  const exportHref = `/api/analytics/portfolio?format=csv&windowDays=${windowDays}`
  const windows = [7, 30, 90].map((days) => {
    const params = new URLSearchParams({ windowDays: String(days) })
    if (initialSelection.length >= MIN_COMPARISON_BUSINESSES) {
      params.set("compare", initialSelection.join(","))
    }
    return { days, href: `/analytics?${params.toString()}` }
  })

  const applicationCount = applications.applications.length
  const siteLabel = `${applicationCount} application${applicationCount === 1 ? "" : "s"}`
  const hadPreviousVisits = bundle.byProject.some((row) => row.previous.totalEvents > 0)

  return (
    <DashboardShell title="Analytics">
      <div className="mx-auto flex w-full max-w-7xl flex-col gap-5 px-6 py-10 lg:px-10">
        <header className="flex flex-wrap items-end justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">Analytics</h1>
              <span className="inline-flex min-w-0 max-w-full items-center gap-1.5 rounded-full border border-border/70 bg-muted/40 px-2.5 py-0.5 text-[11px] text-muted-foreground">
                <Layers className="size-3 shrink-0" aria-hidden />
                <span className="truncate">{siteLabel}</span>
                <span aria-hidden>·</span>
                <span className="whitespace-nowrap">Last {bundle.summary.windowDays} days</span>
              </span>
              {bundle.sampled ? <Chip tone="warning">Sampled read</Chip> : null}
              {bundle.summary.sessions === 0 ? (
                <Chip tone="warning">{hadPreviousVisits ? "Quiet this window" : "Not reporting yet"}</Chip>
              ) : null}
            </div>
            <p className="mt-1 max-w-2xl text-sm leading-6 text-muted-foreground">
              What visitors do across{" "}
              {applications.truncated
                ? "the applications shown here"
                : "every application whose analytics is being recorded"}
              : sessions, paths, clicks, revenue and the friction worth fixing. Open one application for its own
              detail.
            </p>
            {applications.truncated ? (
              <p className="mt-2 text-xs text-muted-foreground">
                Showing {applicationCount} of {applications.total} applications.{" "}
                <Link href="/projects" className="text-primary hover:underline">
                  Open All businesses
                </Link>{" "}
                for the rest.
              </p>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Link href="/projects" className={buttonVariants({ variant: "outline", size: "sm" })}>
              <Layers className="size-3.5" aria-hidden />
              All businesses
            </Link>
            {bundle.summary.sessions > 0 ? (
              <Link href={exportHref} className={buttonVariants({ variant: "outline", size: "sm" })}>
                <Download className="size-3.5" aria-hidden />
                Export CSV
              </Link>
            ) : null}
          </div>
        </header>

        <CustomerInsightsPanel
          projectIds={applications.projectIds}
          canAccess={!customerInsightsDenied}
          denialMessage={customerInsightsDenied?.message}
          defaultOpen={query.customerInsights === "1"}
        />

        {applicationCount === 0 ? (
          <SectionCard
            icon={BarChart3}
            title="No applications yet"
            description="Analytics is recorded per application. Create or connect a business, install its snippet or SDK, and its visits will appear here."
          >
            <div className="flex flex-wrap items-center gap-2">
              <Link href="/new" className={buttonVariants({ variant: "default", size: "sm" })}>
                Start a business
              </Link>
              <Link href="/new/existing" className={buttonVariants({ variant: "outline", size: "sm" })}>
                Connect a business
              </Link>
            </div>
          </SectionCard>
        ) : (
          <PortfolioAnalyticsLive
            key={liveEndpoint}
            initial={{
              summary: bundle.summary,
              previousSummary: bundle.previousSummary,
              comparison: bundle.comparison,
              funnel: bundle.funnel,
              retention: bundle.retention,
              timeline: bundle.timeline,
              byProject: bundle.byProject,
              sampled: bundle.sampled,
            }}
            endpoint={liveEndpoint}
            exportHref={exportHref}
            applications={applications.applications}
            windows={windows}
            comparisonPanel={
              <MultiBusinessComparisonPanel
                applications={applications.applications}
                initialSelection={initialSelection}
                initialData={initialComparison}
                canCompare={canCompare}
                denialMessage={multiBusinessDenied?.message}
                windowDays={windowDays}
              />
            }
          />
        )}
      </div>
    </DashboardShell>
  )
}
