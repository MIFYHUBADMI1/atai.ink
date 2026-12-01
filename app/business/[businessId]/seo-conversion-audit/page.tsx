import Link from "next/link"
import { BarChart3, BookOpenCheck, Globe, ScanText, SearchCheck, Settings2, Sparkles, TrendingUp } from "lucide-react"

import { NotConnected } from "@/components/connected-business/not-connected"
import { Chip, EmptyPanel, PageHero, SectionCard } from "@/components/connected-business/page-ui"
import { SeoOptimizationReportView } from "@/components/connected-business/seo-optimization-report"
import { SiteReadingCard } from "@/components/connected-business/site-reading-card"
import { AssessmentReport } from "@/components/existing-business/assessment-report"
import { SeoAuditPanel } from "@/components/marketing/seo-audit-panel"
import { buttonVariants } from "@/components/ui/button"
import { formatTimestamp } from "@/lib/client/format"
import { verifiedHostnameForBusiness } from "@/lib/connected-business/anchor"
import { businessPageContext } from "@/lib/connected-business/page-context"
import { buildSeoOptimizationReport } from "@/lib/connected-business/seo-optimization"
import { auditableSiteUrl } from "@/lib/connected-business/site-url"
import { buildIntakeView } from "@/lib/existing-business/view"
import { listProjectDomains } from "@/lib/domain/service"
import { getProductAnalyticsReport } from "@/lib/analytics/product/service"
import { emptyProductSummary } from "@/lib/analytics/product/summary"
import { isSeoAuditEnabledForUser } from "@/lib/marketing/feature-flags"
import { getSeoAuditAffordability } from "@/lib/marketing/seo/credits"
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
 * founder reads the assessment, runs the audit, reads the diagnosis and asks
 * the co-founder for a fix prompt.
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
  const assessment = view.assessment.result
  const pagesRead = reading?.pages.length ?? 0
  const verifiedHost = await verifiedHostnameForBusiness(business.id)
  const hostname = verifiedHost ?? hostnameOf(project.intake?.website?.url ?? project.sourceUrl ?? null)
  const verified = Boolean(verifiedHost)
  const site = await auditableSiteUrl(project)

  const seoEnabled = isSeoAuditEnabledForUser(user.id, user.featurePreferences)
  const seoAffordability = seoEnabled ? await getSeoAuditAffordability(user.id) : null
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

  return (
    <div className="flex flex-col gap-6">
      <PageHero
        eyebrow="SEO & conversion audit"
        title={`Find what stops ${hostname ?? "your site"} being found and chosen`}
        description="The first read of the business, a bounded crawl, a live search sample and your own analytics in one place. Each weak page gets a reason and a fix prompt; no ranking, traffic or conversion is invented."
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
            {assessment?.generatedAt ? <Chip>Written {formatTimestamp(assessment.generatedAt)}</Chip> : null}
            {seoEnabled && seoAffordability ? <Chip>Audit · {seoAffordability.cost} credits</Chip> : null}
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

      {assessment ? (
        <SectionCard
          icon={Sparkles}
          title="The first read"
          description="What Atai understood, what it recommends first, and the evidence behind each call."
        >
          <AssessmentReport assessment={assessment} />
        </SectionCard>
      ) : (
        <EmptyPanel
          icon={BookOpenCheck}
          title="No read has been written yet"
          description="The first read appears here once the assessment has finished. It is written from your own words and the public pages of your site."
          action={
            <Link href={`/business/${business.id}`} className={buttonVariants()}>
              Back to the setup
            </Link>
          }
        />
      )}

      <SiteReadingCard
        businessId={business.id}
        reading={reading}
        hostname={hostname}
        verified={view.domain.verified}
      />

      <SeoOptimizationReportView
        businessId={business.id}
        report={seoReport}
        auditStatus={seoLatest?.status ?? null}
      />

      <div id="seo-audit" className="scroll-mt-24">
        <SeoAuditPanel
          apiBase={`/api/businesses/${business.id}`}
          state={{
            enabled: seoEnabled,
            ready: Boolean(site),
            notReadyMessage:
              "Prove your domain first — the audit reads only an address you have proved you own. Finish the domain step in Overview.",
            cost: seoAffordability?.cost ?? 0,
            available: seoAffordability?.available ?? 0,
            latest: seoLatest
              ? {
                  url: seoLatest.url,
                  status: seoLatest.status,
                  score: seoLatest.score,
                  auditScore: seoLatest.auditScore ?? null,
                  pagesCrawled: seoLatest.pagesCrawled,
                  findings: seoLatest.findings,
                  searchVisibility: seoLatest.searchVisibility ?? null,
                  fromCache: seoLatest.fromCache,
                  createdAt: seoLatest.createdAt,
                }
              : null,
          }}
        />
      </div>
    </div>
  )
}
