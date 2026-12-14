import Link from "next/link"
import { Download, Globe2, KeyRound } from "lucide-react"

import { PlanFeatureGate } from "@/components/billing/plan-feature-gate"
import { AnalyticsConsentCard } from "@/components/connected-business/analytics-consent-card"
import { BusinessAnalyticsLive } from "@/components/connected-business/business-analytics-live"
import { CustomerInsightsPanel } from "@/components/analytics/customer-insights"
import { NotConnected } from "@/components/connected-business/not-connected"
import { Chip } from "@/components/connected-business/page-ui"
import { buttonVariants } from "@/components/ui/button"
import { authorizeBI, authorizeCustomerInsights, entitlementDenial } from "@/lib/billing/entitlements/require"
import { resolveBusinessTeamSettings } from "@/lib/business/team-settings"
import { verifiedHostnameForBusiness } from "@/lib/connected-business/anchor"
import { auditableSiteUrl, previewSiteUrl } from "@/lib/connected-business/site-url"
import { businessPageContext } from "@/lib/connected-business/page-context"
import { toPromotionImpactView } from "@/lib/connected-business/promotion-view"
import { promotionOverviewForBusiness } from "@/lib/connected-business/promotions"
import {
  getProductAnalytics,
  getProductComparison,
  getProductFunnel,
  getProductRetention,
  getProductTimeline,
  getPromotionBaselineComparison,
} from "@/lib/analytics/product/service"
import { parseFunnelSteps } from "@/lib/analytics/product/http"
import { emptyProductSummary, type ProductSummary } from "@/lib/analytics/product/summary"
import type {
  ProductFunnel,
  ProductFunnelStep,
  ProductRetention,
  ProductTimelineSession,
} from "@/lib/analytics/product/insights"

export const dynamic = "force-dynamic"

function hostnameOf(url?: string | null): string | null {
  if (!url) return null
  try {
    return new URL(url).hostname
  } catch {
    return null
  }
}

function parseWindow(raw?: string): number {
  const value = Number(raw ?? 30)
  return Number.isFinite(value) ? Math.max(1, Math.min(90, Math.floor(value))) : 30
}

function parseRetention(raw?: string): { unit: "day" | "week"; periods: number } {
  const [unit, periods] = (raw ?? "week:6").split(":")
  const parsed = Number(periods ?? 6)
  return {
    unit: unit === "day" ? "day" : "week",
    periods: Number.isFinite(parsed) ? Math.max(1, Math.min(12, Math.floor(parsed))) : 6,
  }
}

function defaultFunnel(summary: ProductSummary): ProductFunnelStep[] {
  const start = summary.entryPages[0]?.path ?? summary.topPages[0]?.path ?? "/"
  const conversionNames = summary.conversions.slice(0, 2).map((conversion) => conversion.name)
  const events = conversionNames.length > 0 ? conversionNames : [summary.customEvents[0]?.name ?? "signup"]
  return [{ type: "page", value: start }, ...events.map((value) => ({ type: "event" as const, value }))]
}

export default async function BusinessAnalyticsPage({
  params,
  searchParams,
}: {
  params: Promise<{ businessId: string }>
  searchParams: Promise<{ windowDays?: string; funnel?: string; retention?: string; timeline?: string; scope?: string; promotion?: string }>
}) {
  const [{ businessId }, query] = await Promise.all([params, searchParams])
  const { user, business, project } = await businessPageContext(businessId, "growth.read")

  if (!project) return <NotConnected businessId={business.id} what="analytics" />

  const planDenied = entitlementDenial(await authorizeBI(business.ownerId))
  if (planDenied) {
    return (
      <PlanFeatureGate
        title="Analytics is not included on this plan"
        description={planDenied.message}
        requiredPlan="Premium Starter"
      />
    )
  }
  const customerInsightsDenied = entitlementDenial(await authorizeCustomerInsights(business.ownerId))

  const windowDays = parseWindow(query.windowDays)
  const comparison = await getProductComparison(project.id, windowDays).catch(() => null)
  const summary = comparison?.current ?? (await getProductAnalytics(project.id, windowDays).catch(() => emptyProductSummary(windowDays)))

  const steps = parseFunnelSteps(query.funnel ?? null) ?? defaultFunnel(summary)
  const retentionOptions = parseRetention(query.retention)
  const timelineLimit = Math.max(1, Math.min(25, Number(query.timeline ?? 12) || 12))
  const scope = query.scope === "visitor" ? "visitor" : "session"

  let funnel: ProductFunnel = { steps: [], overallConversionRate: 0, scope, sampled: false }
  let retention: ProductRetention = { unit: retentionOptions.unit, periods: retentionOptions.periods, cohorts: [], sampled: false }
  let timeline: ProductTimelineSession[] = []

  if (summary.sessions > 0) {
    const [funnelResult, retentionResult, timelineResult] = await Promise.all([
      getProductFunnel(project.id, steps, { windowDays, scope }).catch(() => funnel),
      getProductRetention(project.id, { windowDays, ...retentionOptions }).catch(() => retention),
      getProductTimeline(project.id, { windowDays, limit: timelineLimit }).catch(() => timeline),
    ])
    funnel = funnelResult
    retention = retentionResult
    timeline = timelineResult
  }

  // The promotion baseline is the first paid package, whatever kind it was.
  // The current window is compared with the same-length window ending on that
  // purchase date, so a founder sees the change from the numbers they had when
  // they bought it. The baseline never moves: it keeps being measured after the
  // package ends and after a later package is bought. The comparison costs one
  // extra event read, so it only runs when the filter asked for it.
  const promotion = await promotionOverviewForBusiness(business.id).catch(() => null)
  const firstPromotion = promotion?.first ?? null
  const promotionImpact =
    query.promotion === "1" && firstPromotion
      ? await getPromotionBaselineComparison(project.id, firstPromotion.purchasedAt, windowDays, Date.now(), {}, summary)
          .then((impact) => toPromotionImpactView(firstPromotion, impact.comparison, impact.days))
          .catch(() => null)
      : null

  // The click heatmap previews the founder's own pages, so it needs their
  // origin — the deployed app or the hostname they proved.
  const site = await auditableSiteUrl(project, business.id)
  const previewSite = site
    ? previewSiteUrl(site, project.intake?.website?.url ?? project.sourceUrl ?? null)
    : null
  const verifiedHost =
    site?.source === "business-domain" ? hostnameOf(site.url) : await verifiedHostnameForBusiness(business.id)
  const hostname = verifiedHost ?? hostnameOf(project.intake?.website?.url ?? project.sourceUrl ?? null)
  const teams = resolveBusinessTeamSettings(business.teamSettings)
  const keysHref = `/business/${business.id}/settings`
  const exportHref = `/api/businesses/${business.id}/analytics?format=csv&windowDays=${windowDays}`
  const liveParams = new URLSearchParams({
    windowDays: String(windowDays),
    compare: "1",
    funnel: steps.map((step) => `${step.type}:${step.value}`).join(","),
    retention: `${retentionOptions.unit}:${retentionOptions.periods}`,
    timeline: String(timelineLimit),
    scope,
  })
  const liveEndpoint = `/api/businesses/${business.id}/analytics?${liveParams.toString()}`
  const screenshotHref = `/api/businesses/${business.id}/site-preview`

  const windows = [7, 30, 90].map((days) => ({
    days,
    href: `/business/${business.id}/analytics?windowDays=${days}`,
  }))
  const siteLabel = hostname ?? business.name

  return (
    <div className="flex flex-col gap-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">Analytics</h1>
            <span className="inline-flex min-w-0 max-w-full items-center gap-1.5 rounded-full border border-border/70 bg-muted/40 px-2.5 py-0.5 text-[11px] text-muted-foreground">
              <Globe2 className="size-3 shrink-0" aria-hidden />
              <span className="truncate">{siteLabel}</span>
              <span aria-hidden>·</span>
              <span className="whitespace-nowrap">Last {summary.windowDays} days</span>
            </span>
            {summary.sampled ? <Chip tone="warning">Sampled read</Chip> : null}
            {summary.sessions === 0 ? <Chip tone="warning">Not reporting yet</Chip> : null}
          </div>
          <p className="mt-1 max-w-2xl text-sm leading-6 text-muted-foreground">
            What visitors do on {siteLabel}: sessions, paths, clicks, revenue and the friction worth fixing.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link href={keysHref} className={buttonVariants({ variant: "outline", size: "sm" })}>
            <KeyRound className="size-3.5" aria-hidden />
            Browser keys
          </Link>
          {summary.sessions > 0 ? (
            <Link href={exportHref} className={buttonVariants({ variant: "outline", size: "sm" })}>
              <Download className="size-3.5" aria-hidden />
              Export CSV
            </Link>
          ) : null}
        </div>
      </header>

      {/* Keyed by the active window: a new window is new data, so the live
          component starts from the server's answer instead of keeping the
          previous window's state. */}
      <CustomerInsightsPanel
        apiBase={`/api/businesses/${business.id}/customer-insights`}
        canAccess={!customerInsightsDenied}
        denialMessage={customerInsightsDenied?.message}
        businessId={business.id}
        businessName={business.name}
        title="Customer insights"
        description="Cohort retention, activation and churn risk for the people behind this business's visits."
      />

      <BusinessAnalyticsLive
        key={windowDays}
        initial={{ summary, comparison: comparison?.comparison ?? null, funnel, retention, timeline, promotion: promotionImpact }}
        endpoint={liveEndpoint}
        initialPromotion={query.promotion === "1" && Boolean(firstPromotion)}
        promotionAvailable={Boolean(firstPromotion)}
        keysHref={keysHref}
        exportHref={exportHref}
        siteUrl={previewSite}
        screenshotHref={previewSite ? screenshotHref : null}
        businessName={business.name}
        hostname={hostname}
        businessId={business.id}
        team={teams.analyticsTeam}
        settingsHref={`/business/${business.id}/settings#specialist-teams`}
        windows={windows}
      />

      <AnalyticsConsentCard
        businessId={business.id}
        initialEnabled={project.analyticsConsent?.enabled === true}
        canManage={user.id === business.ownerId}
      />
    </div>
  )
}
