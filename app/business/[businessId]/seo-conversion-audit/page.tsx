import { BadgeCheck, Globe, ShieldAlert } from "lucide-react"

import { PlanFeatureGate } from "@/components/billing/plan-feature-gate"
import { NotConnected } from "@/components/connected-business/not-connected"
import { SeoAuditHeroActions } from "@/components/connected-business/seo-audit-hero-actions"
import { SeoConversionJourney } from "@/components/connected-business/seo-journey"
import { SeoSpecialistProvider } from "@/components/connected-business/seo-specialist-panel"
import type { SeoPanelState } from "@/components/marketing/seo-audit-panel"
import { authorizeSeo, entitlementDenial } from "@/lib/billing/entitlements/require"
import { requireBusinessAccess } from "@/lib/business/access"
import { formatTimestamp } from "@/lib/client/format"
import { cn } from "@/lib/utils"
import type { SeoBriefInput } from "@/lib/connected-business/seo-fix-brief"
import { verifiedHostnameForBusiness } from "@/lib/connected-business/anchor"
import { businessPageContext } from "@/lib/connected-business/page-context"
import { resolveBusinessTeamSettings } from "@/lib/business/team-settings"
import { buildSeoOptimizationReport } from "@/lib/connected-business/seo-optimization"
import { buildSeoJourney } from "@/lib/connected-business/seo-journey"
import { auditableSiteUrl } from "@/lib/connected-business/site-url"
import { buildIntakeView } from "@/lib/existing-business/view"
import { listProjectDomains } from "@/lib/domain/service"
import { getProductAnalyticsReport } from "@/lib/analytics/product/service"
import { emptyProductSummary } from "@/lib/analytics/product/summary"
import { isSeoAuditEnabledForUser } from "@/lib/marketing/feature-flags"
import { getSeoJourneyAffordability } from "@/lib/marketing/seo/journey-cost"
import { getLatestSeoAudit } from "@/lib/marketing/seo/service"

export const dynamic = "force-dynamic"

function hostnameOf(url?: string | null): string | null {
  if (!url) return null
  try {
    return new URL(url).hostname
  } catch {
    return null
  }
}

/**
 * The dedicated SEO & conversion audit.
 *
 * It owns the first read, the crawl, the live search sample and the page-level
 * analytics read. Growth keeps the strategy surface; this page is where a
 * founder walks the evidence-first journey and asks the SEO Specialist for a
 * persistent suggestion file.
 */
export default async function BusinessSeoConversionAuditPage({
  params,
}: {
  params: Promise<{ businessId: string }>
}) {
  const { businessId } = await params
  const { user, actor, business, project } = await businessPageContext(businessId, "growth.read")

  if (!project) return <NotConnected businessId={business.id} what="the first read and SEO audit" />

  const planDenied = entitlementDenial(await authorizeSeo(business.ownerId))
  if (planDenied) {
    return (
      <PlanFeatureGate
        title="SEO & conversion is not included on this plan"
        description={planDenied.message}
        requiredPlan="Premium Starter"
      />
    )
  }

  const canRun = await requireBusinessAccess({
    businessId: business.id,
    actor,
    permission: "growth.publish",
  })
    .then(() => true)
    .catch(() => false)

  const seoEnabled = isSeoAuditEnabledForUser(user.id, user.featurePreferences)

  // Every read here is independent of the others; the intake view is derived
  // from the domains afterwards. Values and fallbacks are unchanged.
  const [domains, verifiedHost, site, seoAffordability, seoLatest, analytics] = await Promise.all([
    listProjectDomains(project.id),
    verifiedHostnameForBusiness(business.id),
    auditableSiteUrl(project, business.id),
    seoEnabled ? getSeoJourneyAffordability(user.id, project) : Promise.resolve(null),
    seoEnabled ? getLatestSeoAudit(project.id) : Promise.resolve(null),
    getProductAnalyticsReport(project.id, 30).catch(() => ({
      summary: emptyProductSummary(30),
      pages: [],
      sampled: false,
      since: Date.now() - 30 * 24 * 60 * 60 * 1000,
      until: Date.now(),
      windowDays: 30,
    })),
  ])

  const view = buildIntakeView(project, domains)
  const reading = project.intake?.website?.reading ?? null
  const assessment = view.assessment.result ?? null
  const readingPages = reading?.pages
  const pagesRead = Array.isArray(readingPages) ? readingPages.length : 0
  const hostname = verifiedHost ?? hostnameOf(project.intake?.website?.url ?? project.sourceUrl ?? null)
  const verified = Boolean(verifiedHost)
  const seoReport = buildSeoOptimizationReport({
    audit: seoLatest,
    summary: analytics.summary,
    pages: Array.isArray(analytics.pages) ? analytics.pages : [],
  })

  const auditPanel: SeoPanelState = {
    enabled: seoEnabled,
    ready: Boolean(site),
    notReadyMessage:
      "Prove your domain first — the audit reads only an address you have proved you own. Finish the domain step in Overview.",
    cost: seoAffordability?.required ?? 0,
    available: seoAffordability?.available ?? 0,
    ...(seoAffordability
      ? {
          costBreakdown: {
            ...seoAffordability.steps,
            total: seoAffordability.required,
          },
        }
      : {}),
    latest: seoLatest
      ? {
          id: seoLatest.id,
          url: seoLatest.url,
          status: seoLatest.status,
          score: seoLatest.score ?? { pass: 0, fail: 0, notObserved: 0 },
          auditScore: seoLatest.auditScore ?? null,
          pagesCrawled: seoLatest.pagesCrawled,
          findings: Array.isArray(seoLatest.findings) ? seoLatest.findings : [],
          searchVisibility: seoLatest.searchVisibility ?? null,
          analysisRaw: seoLatest.analysisRaw ?? null,
          analysisParseIssue: seoLatest.analysisParseIssue ?? null,
          fromCache: seoLatest.fromCache,
          createdAt: seoLatest.createdAt,
        }
      : null,
  }

  const journey = buildSeoJourney({
    businessId: business.id,
    hostname,
    verified,
    reading,
    ...(project.intake?.website?.status ? { websiteStageStatus: project.intake.website.status } : {}),
    ...(project.intake?.website?.errorMessage ? { websiteError: project.intake.website.errorMessage } : {}),
    assessment,
    assessmentAttemptedAt: view.assessment.attemptedAt ?? null,
    auditStatus: seoLatest?.status ?? null,
    auditCreatedAt: seoLatest?.createdAt ?? null,
    report: seoReport,
    analysis: seoLatest?.analysis ?? null,
    analysisRaw: seoLatest?.analysisRaw ?? null,
    analysisParseIssue: seoLatest?.analysisParseIssue ?? null,
    analysisModel: seoLatest?.recommendationsMeta?.model ?? null,
    analytics: analytics.summary,
    auditEnabled: seoEnabled,
    auditReady: Boolean(site),
  })

  const scoreValue =
    seoLatest?.status === "completed" && seoLatest.auditScore?.value != null ? seoLatest.auditScore.value : null
  const scoreDot =
    scoreValue === null
      ? "bg-muted-foreground/40"
      : scoreValue >= 80
        ? "bg-emerald-500"
        : scoreValue >= 50
          ? "bg-amber-500"
          : "bg-red-500"
  const scoreLabel = scoreValue === null ? "SEO score not measured yet" : `SEO score ${scoreValue}/100`
  const metaItems = [
    pagesRead > 0 ? `${pagesRead} page${pagesRead === 1 ? "" : "s"} read` : null,
    assessment?.generatedAt ? `Assessed ${formatTimestamp(assessment.generatedAt)}` : null,
    analytics.summary.sessions > 0 ? "Analytics reporting" : "Analytics not reporting yet",
    seoEnabled && seoAffordability ? `Full process · ${seoAffordability.required} credits` : null,
  ].filter((item): item is string => item !== null)

  const specialistBrief: SeoBriefInput = {
    businessName: business.name,
    siteUrl: auditPanel.latest?.url ?? (hostname ? `https://${hostname}` : ""),
    journey,
    reading,
    assessment,
    audit: auditPanel.latest,
    run: {
      verified,
      pagesRead,
      assessmentAt: assessment?.generatedAt ?? null,
      costCredits: seoAffordability?.required ?? null,
      score: scoreValue,
      analyticsSessions: analytics.summary.sessions,
      windowDays: 30,
    },
  }
  const briefInput: SeoBriefInput | null = journey.analysis || journey.analysisRaw ? specialistBrief : null
  const teams = resolveBusinessTeamSettings(business.teamSettings)

  return (
    <SeoSpecialistProvider
      businessId={business.id}
      hostname={hostname}
      score={scoreValue}
      briefInput={specialistBrief}
      audit={{ cost: auditPanel.cost, available: auditPanel.available, ready: auditPanel.ready }}
      team={teams.seoSpecialist}
      settingsHref={`/business/${business.id}/settings#specialist-teams`}
    >
    <div className="flex flex-col gap-6">
      <header className="rounded-2xl border border-border/80 bg-card px-5 py-4 sm:px-6 sm:py-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between lg:gap-6">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-primary">
                SEO &amp; conversion audit
              </span>
              <span className="size-1 rounded-full bg-border" aria-hidden />
              {hostname ? (
                <span className="inline-flex min-w-0 items-center gap-1 text-xs text-muted-foreground">
                  <Globe className="size-3 shrink-0" aria-hidden />
                  <span className="break-all font-mono">{hostname}</span>
                </span>
              ) : null}
              {verified ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2 py-0.5 text-[10px] font-medium uppercase tracking-[0.12em] text-emerald-700 dark:text-emerald-400">
                  <BadgeCheck className="size-3" aria-hidden />
                  Domain proved
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/10 px-2 py-0.5 text-[10px] font-medium uppercase tracking-[0.12em] text-amber-700 dark:text-amber-400">
                  <ShieldAlert className="size-3" aria-hidden />
                  Prove the domain to audit it
                </span>
              )}
            </div>

            <h1 className="mt-2 break-words text-2xl font-semibold tracking-tight">{hostname ?? "your site"}</h1>
            <p className="mt-1 text-sm leading-6 text-muted-foreground">
              Evidence-backed diagnosis, search opportunities, and execution plan.
            </p>

            {metaItems.length ? (
              <div className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                {metaItems.map((item, index) => (
                  <span key={item} className="inline-flex items-center gap-2">
                    {index > 0 ? <span className="size-1 rounded-full bg-border" aria-hidden /> : null}
                    {item}
                  </span>
                ))}
              </div>
            ) : null}
          </div>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center lg:shrink-0 lg:flex-col lg:items-end">
            <div
              role="group"
              aria-label={scoreLabel}
              className="flex items-center gap-3 rounded-xl border border-border/80 bg-background/60 px-3 py-2"
            >
              <span className={cn("size-2.5 shrink-0 rounded-full", scoreDot)} aria-hidden />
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
            <SeoAuditHeroActions hasAudit={Boolean(seoLatest)} briefInput={briefInput} canRun={canRun} />
          </div>
        </div>
      </header>

      <SeoConversionJourney
        businessId={business.id}
        journey={journey}
        reading={reading}
        assessment={assessment}
        auditPanel={auditPanel}
        canRun={canRun}
      />
    </div>
    </SeoSpecialistProvider>
  )
}
