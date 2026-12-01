import Link from "next/link"
import { BarChart3, Globe, ScanText, SearchCheck, Settings2, TrendingUp } from "lucide-react"

import { NotConnected } from "@/components/connected-business/not-connected"
import { Chip, PageHero } from "@/components/connected-business/page-ui"
import { SeoConversionJourney } from "@/components/connected-business/seo-journey"
import type { SeoPanelState } from "@/components/marketing/seo-audit-panel"
import { buttonVariants } from "@/components/ui/button"
import { formatTimestamp } from "@/lib/client/format"
import { verifiedHostnameForBusiness } from "@/lib/connected-business/anchor"
import { businessPageContext } from "@/lib/connected-business/page-context"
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
 * founder walks the evidence-first journey and asks the co-founder for a
 * persistent suggestion file.
 */
export default async function BusinessSeoConversionAuditPage({
  params,
}: {
  params: Promise<{ businessId: string }>
}) {
  const { businessId } = await params
  const { user, business, project } = await businessPageContext(businessId, "growth.read")

  if (!project) return <NotConnected businessId={business.id} what="the first read and SEO audit" />

  const domains = await listProjectDomains(project.id)
  const view = buildIntakeView(project, domains)
  const reading = project.intake?.website?.reading ?? null
  const assessment = view.assessment.result ?? null
  const pagesRead = reading?.pages.length ?? 0
  const verifiedHost = await verifiedHostnameForBusiness(business.id)
  const hostname = verifiedHost ?? hostnameOf(project.intake?.website?.url ?? project.sourceUrl ?? null)
  const verified = Boolean(verifiedHost)
  const site = await auditableSiteUrl(project, business.id)

  const seoEnabled = isSeoAuditEnabledForUser(user.id, user.featurePreferences)
  const seoAffordability = seoEnabled ? await getSeoJourneyAffordability(user.id, project) : null
  const seoLatest = seoEnabled ? await getLatestSeoAudit(project.id) : null
  const analytics = await getProductAnalyticsReport(project.id, 30).catch(() => ({
    summary: emptyProductSummary(30),
    pages: [],
    sampled: false,
    since: Date.now() - 30 * 24 * 60 * 60 * 1000,
    until: Date.now(),
    windowDays: 30,
  }))
  const seoReport = buildSeoOptimizationReport({
    audit: seoLatest,
    summary: analytics.summary,
    pages: analytics.pages,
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
          score: seoLatest.score,
          auditScore: seoLatest.auditScore ?? null,
          pagesCrawled: seoLatest.pagesCrawled,
          findings: seoLatest.findings,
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
  return (
    <div className="flex flex-col gap-6">
      <PageHero
        eyebrow="SEO & conversion audit"
        title={`Find what stops ${hostname ?? "your site"} being found and chosen`}
        description="A fresh examination, the business behind the website, the diagnosis, the opportunities and a co-founder plan in one connected journey. No ranking, traffic or conversion is invented."
        meta={
          <>
            {hostname ? (
              <Chip tone="primary">
                <Globe className="size-3" aria-hidden />
                <span className="break-all">{hostname}</span>
              </Chip>
            ) : null}
            {verified ? (
              <Chip tone="success">Domain proved</Chip>
            ) : (
              <Chip tone="warning">Prove the domain to audit it</Chip>
            )}
            {pagesRead > 0 ? (
              <Chip>
                <ScanText className="size-3" aria-hidden />
                {pagesRead} page{pagesRead === 1 ? "" : "s"} read
              </Chip>
            ) : null}
            {assessment?.generatedAt ? <Chip>Assessment {formatTimestamp(assessment.generatedAt)}</Chip> : null}
            {seoEnabled && seoAffordability ? <Chip>Full process · {seoAffordability.required} credits</Chip> : null}
            {seoLatest?.status === "completed" && seoLatest.auditScore?.value != null ? (
              <Chip
                tone={
                  seoLatest.auditScore.value >= 80
                    ? "success"
                    : seoLatest.auditScore.value >= 50
                      ? "warning"
                      : "danger"
                }
              >
                SEO score {seoLatest.auditScore.value}/100
              </Chip>
            ) : null}
            <Chip tone={analytics.summary.sessions > 0 ? "success" : "warning"}>
              <BarChart3 className="size-3" aria-hidden />
              {analytics.summary.sessions > 0 ? "Analytics reporting" : "Analytics not reporting yet"}
            </Chip>
          </>
        }
        actions={
          <>
            <a href="#seo-audit" className={buttonVariants({ size: "sm" })}>
              <SearchCheck className="size-3.5" aria-hidden />
              Run the crawl
            </a>
            <Link
              href={`/business/${business.id}/growth`}
              className={buttonVariants({ variant: "outline", size: "sm" })}
            >
              <TrendingUp className="size-3.5" aria-hidden />
              Growth
            </Link>
            <Link
              href={`/business/${business.id}/analytics`}
              className={buttonVariants({ variant: "outline", size: "sm" })}
            >
              <BarChart3 className="size-3.5" aria-hidden />
              Full analytics
            </Link>
            <Link
              href={`/business/${business.id}/settings`}
              className={buttonVariants({ variant: "outline", size: "sm" })}
            >
              <Settings2 className="size-3.5" aria-hidden />
              Browser key
            </Link>
          </>
        }
      />

      <SeoConversionJourney
        businessId={business.id}
        journey={journey}
        reading={reading}
        assessment={assessment}
        auditPanel={auditPanel}
      />
    </div>
  )
}
