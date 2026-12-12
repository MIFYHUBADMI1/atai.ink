import Link from "next/link"
import { DashboardShell } from "@/components/dashboard/dashboard-shell"
import { PlanFeatureGate } from "@/components/billing/plan-feature-gate"
import { GrowthOverviewView } from "@/components/marketing/growth-overview-view"
import { LaunchKitPanel } from "@/components/marketing/launch-kit-panel"
import { MarketGuide } from "@/components/marketing/market-guide"
import { SeoAuditPanel } from "@/components/marketing/seo-audit-panel"
import { ProductAnalyticsPanel } from "@/components/marketing/product-analytics"
import { ProjectComingSoon } from "@/components/workspace/project-coming-soon"
import { getCurrentUser } from "@/lib/auth/session"
import { getProductAnalytics } from "@/lib/analytics/product/service"
import { emptyProductSummary } from "@/lib/analytics/product/summary"
import { getGrowthOverview } from "@/lib/marketing/growth-overview"
import { isGrowthOverviewEnabledForUser, isMarketStudioEnabled, isSeoAuditEnabledForUser } from "@/lib/marketing/feature-flags"
import { marketingStudioDenial } from "@/lib/marketing/studio/access"
import { getLaunchKitPanelData } from "@/lib/marketing/launch-kit-panel-data"
import { getSeoAuditAffordability } from "@/lib/marketing/seo/credits"
import { getLatestSeoAudit } from "@/lib/marketing/seo/service"
import { requireOwnedProject } from "@/lib/workspace/require-owned-project"
import { userHasRealBusiness } from "@/lib/dashboard/business-access"
import { BusinessLockedForProject } from "@/components/workspace/business-locked"
import { LockedSection } from "@/components/billing/locked-feature"
import { authorizeBI, entitlementDenial } from "@/lib/billing/entitlements/require"

/**
 * Growth Overview route (Phase 2). Authorization is unchanged from every
 * other project page: requireOwnedProject session-checks the user and 404s on
 * any non-owner (uniform notFound — no existence leak). The feature flag is
 * evaluated server-side only; when disabled, this route renders the EXACT
 * previous coming-soon experience.
 *
 * The SEO visibility panel (Phase 3) is added below the overview. Reading the
 * latest audit is free; running one is a separate credit-charged POST and is
 * only shown when the SEO flag is enabled for this user.
 */
export default async function ProjectMarketPage({ params }: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await params
  const project = await requireOwnedProject(projectId, `/project/${projectId}/market`)
  if (!(await userHasRealBusiness(project.userId))) return <BusinessLockedForProject section="Market & grow" projectId={project.id} />
  const user = await getCurrentUser()

  if (!user || !isGrowthOverviewEnabledForUser(user.id)) {
    return (
      <ProjectComingSoon
        projectId={project.id}
        projectName={project.name}
        kicker="Market & grow"
        title={`Market for ${project.name}`}
        description="This view will already know this product and who it is for. You will not have to re-explain the business. The experience is not available yet."
      />
    )
  }

  const planDenied = entitlementDenial(await authorizeBI(project.userId))
  if (planDenied) {
    return (
      <DashboardShell title={project.name} projectId={project.id}>
        <PlanFeatureGate
          title="Market & growth is not included on this plan"
          description={planDenied.message}
          requiredPlan="Premium Starter"
          feature="Market & growth"
        />
      </DashboardShell>
    )
  }

  // Read-only assembly: no credits charged for viewing this page.
  const overview = await getGrowthOverview({ user, project })

  const studioEnabled = isMarketStudioEnabled()
  const studioPlanDenied = await marketingStudioDenial(user.id)
  const launchKit = studioEnabled && !studioPlanDenied ? await getLaunchKitPanelData(user.id, project.id) : null

  const seoEnabled = isSeoAuditEnabledForUser(user.id, user.featurePreferences)
  const deployed = project.deployment?.status === "success" && Boolean(project.deployment?.productionUrl)
  const seoAffordability = seoEnabled ? await getSeoAuditAffordability(user.id) : null
  const seoLatest = seoEnabled ? await getLatestSeoAudit(project.id) : null
  // A measurement panel is not worth failing a page over.
  const product = await getProductAnalytics(project.id, 30).catch(() => emptyProductSummary(30))

  return (
    <DashboardShell title={project.name} projectId={project.id}>
      {/* One responsive content column for the whole page: phone gutters,
          comfortable desktop measure, and consistent spacing between blocks. */}
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-4 pb-12 pt-6 sm:gap-8 sm:px-6 sm:pt-8 lg:px-8 lg:pb-16">
        <MarketGuide />
        <div data-tour="launch-kit" data-atai-tour="market-launch-kit">
          {launchKit && (
            <LaunchKitPanel
              projectId={project.id}
              slots={launchKit.slots}
              creditsAvailable={launchKit.creditsAvailable}
              textReady={launchKit.textReady}
            />
          )}
        </div>
        <div data-tour="overview" data-atai-tour="market-overview">
          <GrowthOverviewView overview={overview} />
        </div>
        <div data-tour="studio" data-atai-tour="market-studio">
          {studioPlanDenied ? (
            <LockedSection feature="Marketing Studio" requiredPlan="Premium Starter" />
          ) : (
            <Link
              href={`/project/${project.id}/studio`}
              className="group flex flex-col gap-3 rounded-2xl border border-border bg-card p-4 transition-colors hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:flex-row sm:items-center sm:justify-between sm:p-5"
            >
              <span className="flex min-w-0 flex-col gap-1">
                <span className="text-base font-semibold tracking-tight sm:text-lg">AI Marketing Studio</span>
                <span className="text-sm leading-6 text-muted-foreground">
                  Draft social posts, emails, website copy, blog articles and strategy briefs, save them in your content
                  library, and plan when to use them. Drafts are never published automatically.
                </span>
              </span>
              <span className="inline-flex shrink-0 items-center gap-1 text-sm font-medium text-primary">
                Open studio <span aria-hidden>→</span>
              </span>
            </Link>
          )}
        </div>
        <div data-tour="seo" data-atai-tour="market-seo">
          <SeoAuditPanel
          apiBase={`/api/projects/${project.id}`}
          state={{
            enabled: seoEnabled,
            ready: deployed,
            notReadyMessage: "Deploy your project to a live URL first — the audit reads only your own deployed site.",
            cost: seoAffordability?.cost ?? 0,
            available: seoAffordability?.available ?? 0,
            href: `/project/${project.id}/market/seo`,
            latest: seoLatest
              ? {
                  id: seoLatest.id,
                  url: seoLatest.url,
                  status: seoLatest.status,
                  score: seoLatest.score,
                  auditScore: seoLatest.auditScore ?? null,
                  pagesCrawled: seoLatest.pagesCrawled,
                  findings: seoLatest.findings,
                  fromCache: seoLatest.fromCache,
                  createdAt: seoLatest.createdAt,
                }
              : null,
          }}
          />
        </div>
        <div data-tour="product-analytics">
          <ProductAnalyticsPanel
            summary={product}
            keysHref={`/project/${project.id}/runtime/keys`}
            exportHref={`/api/projects/${project.id}/analytics?format=csv&windowDays=${product.windowDays}`}
          />
        </div>
      </div>
    </DashboardShell>
  )
}
