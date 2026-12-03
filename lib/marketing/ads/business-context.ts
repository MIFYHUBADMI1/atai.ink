import "server-only"

/**
 * Admin-only subject context for a campaign request.
 *
 * Callers must be behind `requireAdmin`. Never import this from a customer
 * route: it reads across the business, project, analytics and SEO domains
 * without a membership check, because an admin is not necessarily a member.
 *
 * Every read is bounded and fail-soft — a missing collection or a failed
 * analytics/SEO read returns null/[] instead of breaking the admin page — and
 * every value is clipped before it leaves this module. The redaction manifest
 * names what is never included.
 */

import { businessIdForProject } from "@/lib/connected-business/anchor"
import { getProductAnalytics } from "@/lib/analytics/product/service"
import { blogContributionsCol } from "@/lib/db/blog-contribution-collections"
import { adCampaignRequestsCol } from "@/lib/db/ads-collections"
import {
  businessDomainsCol,
  businessMembersCol,
  businessesCol,
  connectedApplicationsCol,
  usersCol,
} from "@/lib/db/collections"
import { growthPackagePurchasesCol } from "@/lib/db/growth-package-collections"
import { objectiveLabel, isBusinessObjectiveId } from "@/lib/existing-business/objectives"
import { getLatestSeoAudit } from "@/lib/marketing/seo/service"
import { store } from "@/lib/store/store"
import type { ProductSummary } from "@/lib/analytics/product/summary"
import type { AdCampaignRequestDoc } from "@/lib/types/ads"
import type { BusinessAssessment, BusinessIntake, BusinessObjectiveId } from "@/lib/types/business-intake"
import type { SeoAuditDoc } from "@/lib/types/db"
import { STATE_LABELS } from "@/lib/types/project"

export type CampaignSubjectSurface = "business" | "project"

export interface CampaignSubjectFinding {
  title: string
  detail: string
}

export interface CampaignSubjectPriority {
  title: string
  explanation: string
  whyItMatters: string
  priority: string
}

export interface CampaignSubjectProfile {
  displayName: string
  description: string
  targetCustomers: string
  objectives: string[]
  website: {
    finalUrl: string
    redirectedFrom: string
    pagesRead: number
    charsRead: number
    pages: Array<{ url: string; title: string; excerpt: string }>
  } | null
  assessment: {
    understanding: string
    currentPosition: string
    strengths: CampaignSubjectFinding[]
    challenges: CampaignSubjectFinding[]
    growthOpportunities: CampaignSubjectFinding[]
    technicalOpportunities: CampaignSubjectFinding[]
    marketingOpportunities: CampaignSubjectFinding[]
    priorities: CampaignSubjectPriority[]
    actionPlan: Array<{ horizon: string; items: string[] }>
    openQuestions: string[]
  } | null
}

export interface CampaignSubjectAnalytics {
  windowDays: number
  sampled: boolean
  sessions: number
  visitors: number
  pageViews: number
  bounceRate: number
  medianSessionMs: number | null
  lastEventAt: number | null
  topPages: Array<{ path: string; views: number; visitors: number }>
  entryPages: Array<{ path: string; sessions: number }>
  exitPages: Array<{ path: string; sessions: number }>
  topClicks: Array<{ label: string; path: string; count: number }>
  channels: Array<{ channel: string; sessions: number }>
  campaigns: Array<{ campaign: string; channel: string; sessions: number }>
  conversions: Array<{ name: string; count: number }>
  revenue: { totalMinor: number | null; currency: string | null }
  signals: string[]
}

export interface CampaignSubjectSeo {
  completedAt: number | null
  score: { pass: number; fail: number; notObserved: number }
  pagesCrawled: number
  findings: Array<{ title: string; detail: string; severity: string; category: string }>
  report: {
    summary: string
    issues: Array<{ title: string; severity: string; evidence: string }>
    opportunities: string[]
    nextSteps: string[]
  } | null
}

export interface CampaignSubjectContext {
  surface: CampaignSubjectSurface
  businessId: string | null
  label: string
  url: string
  business: { id: string; name: string; status: string; createdAt: number } | null
  applications: Array<{
    id: string
    name: string
    kind: string
    primaryUrl: string
    hostVerified: boolean
    firstSeenAt: number | null
    lastSeenAt: number | null
  }>
  members: Array<{ name: string; email: string; role: string }>
  verifiedDomains: Array<{ hostname: string; verifiedAt: number | null; verifiedMethod: string | null }>
  project: {
    id: string
    name: string
    state: string
    stateLabel: string
    idea: string
    liveUrl: string
    sourceUrl: string
    startingPoint: string
    createdAt: number
  } | null
  profile: CampaignSubjectProfile | null
  analytics: CampaignSubjectAnalytics | null
  seo: CampaignSubjectSeo | null
  growth: {
    packages: Array<{
      id: string
      packageName: string
      status: string
      expertPostState: string
      creditsPrice: number
      chargedAt: number
      blogPostCredits: number
      blogPostCreditsRemaining: number
    }>
    blog: Array<{ id: string; title: string; status: string; submittedAt: number | null }>
  }
  campaignHistory: Array<{
    id: string
    status: string
    objective: string
    businessName: string
    creditsCharged: number
    submittedAt: number
  }>
  otherProjects: Array<{
    id: string
    name: string
    idea: string
    state: string
    stateLabel: string
    liveUrl: string
    sourceUrl: string
    createdAt: number
  }>
  redaction: { exclusions: string[]; note: string }
}

export const CAMPAIGN_CONTEXT_EXCLUSIONS = [
  "Passwords and authentication secrets",
  "API keys, runtime keys and domain-verification tokens",
  "Payment card details",
  "End-visitor identifiers and personal data",
  "Private repository contents",
] as const

function clip(value: string | undefined | null, max: number): string {
  if (!value) return ""
  return value.length > max ? value.slice(0, max) : value
}

function take<T>(items: T[] | undefined | null, max: number): T[] {
  return (items ?? []).slice(0, max)
}

function toProfile(intake: BusinessIntake | undefined, projectName: string): CampaignSubjectProfile | null {
  if (!intake) return null
  const reading = intake.website?.reading
  const assessment = intake.assessment?.result
  const objectives = (intake.objectives ?? [])
    .filter(isBusinessObjectiveId)
    .map((id: BusinessObjectiveId) => objectiveLabel(id))
    .slice(0, 10)

  return {
    displayName: clip(intake.displayName ?? projectName, 200),
    description: clip(intake.description, 800),
    targetCustomers: clip(intake.targetCustomers, 600),
    objectives,
    website: reading
      ? {
          finalUrl: clip(reading.finalUrl ?? intake.website?.url ?? "", 500),
          redirectedFrom: clip(reading.redirectedFrom, 500),
          pagesRead: reading.pagesRead,
          charsRead: reading.charsRead,
          pages: take(reading.pages, 5).map((page) => ({
            url: clip(page.url, 500),
            title: clip(page.title, 200),
            excerpt: clip(page.excerpt, 400),
          })),
        }
      : null,
    assessment: assessment ? toAssessment(assessment) : null,
  }
}

function toAssessment(assessment: BusinessAssessment): NonNullable<CampaignSubjectProfile["assessment"]> {
  return {
    understanding: clip(assessment.understanding, 1200),
    currentPosition: clip(assessment.currentPosition, 800),
    strengths: take(assessment.strengths, 5).map((f) => ({ title: clip(f.title, 200), detail: clip(f.detail, 400) })),
    challenges: take(assessment.challenges, 5).map((f) => ({ title: clip(f.title, 200), detail: clip(f.detail, 400) })),
    growthOpportunities: take(assessment.growthOpportunities, 5).map((f) => ({
      title: clip(f.title, 200),
      detail: clip(f.detail, 400),
    })),
    technicalOpportunities: take(assessment.technicalOpportunities, 5).map((f) => ({
      title: clip(f.title, 200),
      detail: clip(f.detail, 400),
    })),
    marketingOpportunities: take(assessment.marketingOpportunities, 5).map((f) => ({
      title: clip(f.title, 200),
      detail: clip(f.detail, 400),
    })),
    priorities: take(assessment.priorities, 5).map((p) => ({
      title: clip(p.title, 200),
      explanation: clip(p.explanation, 400),
      whyItMatters: clip(p.whyItMatters, 400),
      priority: p.priority,
    })),
    actionPlan: take(assessment.actionPlan, 3).map((group) => ({
      horizon: group.horizon,
      items: take(group.items, 10).map((item) => clip(item, 300)),
    })),
    openQuestions: take(assessment.openQuestions, 8).map((q) => clip(q, 300)),
  }
}

function toAnalytics(summary: ProductSummary | null): CampaignSubjectAnalytics | null {
  if (!summary) return null
  return {
    windowDays: summary.windowDays,
    sampled: summary.sampled,
    sessions: summary.sessions,
    visitors: summary.visitors,
    pageViews: summary.pageViews,
    bounceRate: summary.bounceRate,
    medianSessionMs: summary.medianSessionMs ?? null,
    lastEventAt: summary.lastEventAt ?? null,
    topPages: take(summary.topPages, 8).map((p) => ({ path: clip(p.path, 300), views: p.views, visitors: p.visitors })),
    entryPages: take(summary.entryPages, 6).map((p) => ({ path: clip(p.path, 300), sessions: p.sessions })),
    exitPages: take(summary.exitPages, 6).map((p) => ({ path: clip(p.path, 300), sessions: p.sessions })),
    topClicks: take(summary.topClicks, 8).map((c) => ({
      label: clip(c.label, 160),
      path: clip(c.path, 300),
      count: c.count,
    })),
    channels: take(summary.channels, 6).map((c) => ({ channel: clip(c.channel, 120), sessions: c.sessions })),
    campaigns: take(summary.campaigns, 6).map((c) => ({
      campaign: clip(c.campaign, 160),
      channel: clip(c.channel, 120),
      sessions: c.sessions,
    })),
    conversions: take(summary.conversions, 8).map((c) => ({ name: clip(c.name, 120), count: c.count })),
    revenue: {
      totalMinor: summary.revenue.totalMinor ?? null,
      currency: summary.revenue.currency ?? null,
    },
    signals: take(summary.signals, 6).map((s) => clip(s, 300)),
  }
}

function toSeo(audit: SeoAuditDoc | null): CampaignSubjectSeo | null {
  if (!audit) return null
  const failing = audit.findings.filter((finding) => finding.status === "fail")
  const analysis = audit.analysis
  return {
    completedAt: audit.completedAt ?? null,
    score: {
      pass: audit.score.pass,
      fail: audit.score.fail,
      notObserved: audit.score.notObserved,
    },
    pagesCrawled: audit.pagesCrawled,
    findings: take(failing, 12).map((finding) => ({
      title: clip(finding.label, 200),
      detail: clip(finding.observed ?? finding.note, 400),
      severity: finding.severity ?? "",
      category: finding.category ?? "",
    })),
    report: analysis
      ? {
          summary: clip(`${analysis.headline} ${analysis.verdict}`, 800),
          issues: take(analysis.issues, 6).map((issue) => ({
            title: clip(issue.title, 200),
            severity: issue.severity,
            evidence: clip(issue.evidence, 300),
          })),
          opportunities: take(analysis.whereToWork, 6).map((priority) =>
            clip(`${priority.area}: ${priority.action}`, 300),
          ),
          nextSteps: take(analysis.nextSteps, 6).map((step) => clip(step, 300)),
        }
      : null,
  }
}

export async function loadCampaignSubjectContext(
  request: AdCampaignRequestDoc,
): Promise<CampaignSubjectContext> {
  const inferredBusinessId =
    request.businessId ?? (await businessIdForProject(request.projectId).catch(() => null))
  const surface: CampaignSubjectSurface =
    request.purchaseSurface ?? (inferredBusinessId ? "business" : "project")
  const isBusiness = surface === "business" && Boolean(inferredBusinessId)
  const businessId = isBusiness ? (inferredBusinessId as string) : null

  const [project, businessDoc, applications, members, domains, growthPackages, blogPosts] =
    await Promise.all([
      store.getProject(request.projectId).catch(() => null),
      businessId
        ? businessesCol()
            .then((col) => col.findOne({ id: businessId }))
            .catch(() => null)
        : null,
      businessId
        ? connectedApplicationsCol()
            .then((col) => col.find({ businessId, archivedAt: null }).limit(10).toArray())
            .catch(() => [])
        : [],
      businessId
        ? businessMembersCol()
            .then((col) => col.find({ businessId, status: "active" }).limit(20).toArray())
            .catch(() => [])
        : [],
      businessId
        ? businessDomainsCol()
            .then((col) => col.find({ businessId, status: "verified" }).limit(10).toArray())
            .catch(() => [])
        : [],
      businessId
        ? growthPackagePurchasesCol()
            .then((col) => col.find({ businessId }).sort({ createdAt: -1 }).limit(10).toArray())
            .catch(() => [])
        : [],
      businessId
        ? blogContributionsCol()
            .then((col) => col.find({ businessId }).sort({ createdAt: -1 }).limit(10).toArray())
            .catch(() => [])
        : [],
    ])

  const memberIds = members.map((member) => member.userId)
  const memberUsers = memberIds.length
    ? await usersCol()
        .then((col) =>
          col
            .find({ id: { $in: memberIds } }, { projection: { id: 1, name: 1, email: 1 } })
            .toArray(),
        )
        .catch(() => [])
    : []
  const userById = new Map(memberUsers.map((user) => [user.id, user]))

  const historyQuery = businessId
    ? { $or: [{ businessId }, { projectId: request.projectId }], id: { $ne: request.id } }
    : { projectId: request.projectId, id: { $ne: request.id } }

  const [analytics, seo, campaignHistory, allProjects] = await Promise.all([
    getProductAnalytics(request.projectId, 30, Date.now(), {}).catch(() => null),
    getLatestSeoAudit(request.projectId).catch(() => null),
    adCampaignRequestsCol()
      .then((col) => col.find(historyQuery).sort({ createdAt: -1 }).limit(10).toArray())
      .catch(() => []),
    store.listProjects(request.userId, 50).catch(() => []),
  ])

  const verifiedDomains = domains.map((domain) => ({
    hostname: clip(domain.hostname, 300),
    verifiedAt: domain.verifiedAt ?? null,
    verifiedMethod: domain.verifiedMethod ?? null,
  }))

  const projectSummary = project
    ? {
        id: project.id,
        name: clip(project.name, 200),
        state: project.state,
        stateLabel: STATE_LABELS[project.state],
        idea: clip(project.idea, 600),
        liveUrl: clip(project.deployment?.productionUrl, 500),
        sourceUrl: clip(project.sourceUrl, 500),
        startingPoint: project.startingPoint ?? "",
        createdAt: project.createdAt,
      }
    : null

  const label = isBusiness
    ? businessDoc?.name ?? request.business.name
    : project?.name ?? request.business.name
  const url = isBusiness
    ? verifiedDomains[0]?.hostname
      ? `https://${verifiedDomains[0].hostname}`
      : request.business.liveUrl
    : project?.deployment?.productionUrl ?? request.business.liveUrl

  return {
    surface,
    businessId,
    label,
    url,
    business: businessDoc
      ? {
          id: businessDoc.id,
          name: businessDoc.name,
          status: businessDoc.status,
          createdAt: businessDoc.createdAt,
        }
      : null,
    applications: applications.map((application) => ({
      id: application.id,
      name: clip(application.name, 200),
      kind: application.kind,
      primaryUrl: clip(application.primaryUrl, 500),
      hostVerified: application.hostVerified,
      firstSeenAt: application.connection?.firstSeenAt ?? null,
      lastSeenAt: application.connection?.lastSeenAt ?? null,
    })),
    members: members.map((member) => {
      const user = userById.get(member.userId)
      return {
        name: clip(user?.name, 200),
        email: clip(user?.email, 320),
        role: member.role,
      }
    }),
    verifiedDomains,
    project: projectSummary,
    profile: toProfile(project?.intake, project?.name ?? request.business.name),
    analytics: toAnalytics(analytics),
    seo: toSeo(seo),
    growth: {
      packages: growthPackages.map((pkg) => ({
        id: pkg.id,
        packageName: clip(pkg.packageName, 200),
        status: pkg.status,
        expertPostState: pkg.expertPostState,
        creditsPrice: pkg.creditsPrice,
        chargedAt: pkg.chargedAt,
        blogPostCredits: pkg.blogPostCredits,
        blogPostCreditsRemaining: pkg.blogPostCreditsRemaining,
      })),
      blog: blogPosts.map((post) => ({
        id: post.id,
        title: clip(post.titleCache, 300),
        status: post.status,
        submittedAt: post.submittedAt ?? null,
      })),
    },
    campaignHistory: campaignHistory.map((history) => ({
      id: history.id,
      status: history.status,
      objective: clip(history.preferences.objective || history.promote.goals[0], 200),
      businessName: clip(history.business.name, 200),
      creditsCharged: history.payment?.status === "paid" ? history.payment.creditsCharged : 0,
      submittedAt: history.submittedAt,
    })),
    otherProjects: allProjects
      .filter((other) => other.id !== request.projectId)
      .slice(0, 12)
      .map((other) => ({
        id: other.id,
        name: clip(other.name, 200),
        idea: clip(other.idea, 200),
        state: other.state,
        stateLabel: STATE_LABELS[other.state],
        liveUrl: clip(other.deployment?.productionUrl, 500),
        sourceUrl: clip(other.sourceUrl, 500),
        createdAt: other.createdAt,
      })),
    redaction: {
      exclusions: [...CAMPAIGN_CONTEXT_EXCLUSIONS],
      note: "Included only to tailor this campaign. Atai never puts these facts in campaign creative without the founder's confirmation.",
    },
  }
}
