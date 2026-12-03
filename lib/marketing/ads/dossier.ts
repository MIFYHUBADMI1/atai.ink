import "server-only"

/**
 * Authorized campaign dossier for admins. Never includes credentials, env
 * vars, API keys, or unrelated secrets.
 */

import { store } from "@/lib/store/store"
import { usersCol } from "@/lib/db/collections"
import { readCombinedMarketingPlan, readValuePropositionText } from "@/lib/analysis/plan-sections"
import { STATE_LABELS } from "@/lib/types/project"
import type { AdCampaignRequestDoc } from "@/lib/types/ads"
import { getAdStrategy } from "./strategy"
import { listAdsKitDrafts } from "@/lib/marketing/studio/ads-kit"
import { listActivities, listPerformance } from "./operations"
import { listAdRequestEventsById } from "./requests"
import { AD_ESTIMATE_DISCLAIMER } from "./request-shared"
import { loadCampaignSubjectContext, type CampaignSubjectContext } from "./business-context"

export async function buildCampaignDossier(request: AdCampaignRequestDoc) {
  const [project, founder, strategy, drafts, events, activities, performance, context] = await Promise.all([
    store.getProject(request.projectId),
    (await usersCol()).findOne({ id: request.userId }, { projection: { email: 1, name: 1, passwordHash: 0 } }),
    getAdStrategy(request.projectId).catch(() => null),
    listAdsKitDrafts(request.projectId, { limit: 20 }).catch(() => []),
    listAdRequestEventsById(request.id, { includeInternal: true }),
    listActivities(request.id),
    listPerformance(request.id),
    loadCampaignSubjectContext(request).catch(() => null),
  ])

  const spec = project?.specification
  const valueProp = spec ? readValuePropositionText(spec) : ""
  const marketingPlan = spec ? readCombinedMarketingPlan(spec) : ""

  return {
    generatedAt: Date.now(),
    disclaimer: AD_ESTIMATE_DISCLAIMER,
    request: {
      id: request.id,
      status: request.status,
      priority: request.priority ?? "normal",
      submittedAt: request.submittedAt,
      updatedAt: request.updatedAt,
      executionMode: request.executionMode ?? "manual",
      business: request.business,
      promote: request.promote,
      audience: request.audience,
      preferences: request.preferences,
      assets: request.assets,
      creation: request.creation,
      proposal: request.proposal ?? null,
      payment: request.payment
        ? {
            status: request.payment.status,
            creditsCharged: request.payment.creditsCharged,
            chargedAt: request.payment.chargedAt,
            refundedAt: request.payment.refundedAt,
          }
        : null,
    },
    founder: {
      id: request.userId,
      name: founder?.name ?? "",
      email: founder?.email ?? "",
    },
    subject: context
      ? {
          surface: context.surface,
          businessId: context.businessId,
          label: context.label,
          url: context.url,
        }
      : {
          surface: "project" as const,
          businessId: null,
          label: request.business?.name ?? "",
          url: request.business?.liveUrl ?? "",
        },
    businessContext: context,
    redaction: context?.redaction ?? { exclusions: [], note: "" },
    project: project
      ? {
          source: "project_record" as const,
          id: project.id,
          name: project.name,
          state: project.state,
          stateLabel: STATE_LABELS[project.state],
          idea: project.idea ?? "",
          liveUrl: project.deployment?.productionUrl ?? "",
          sourceUrl: project.sourceUrl ?? "",
        }
      : { source: "missing" as const, id: request.projectId },
    application: {
      source: "project_saved_data" as const,
      valueProposition: valueProp.slice(0, 4000),
      marketingPlan: marketingPlan.slice(0, 8000),
      targetUsers: spec && "targetUsers" in spec ? String((spec as { targetUsers?: unknown }).targetUsers ?? "") : "",
    },
    founderStrategy: strategy
      ? {
          source: "founder_supplied" as const,
          positioning: strategy.positioning,
          icp: strategy.icp,
          geographies: strategy.geographies,
          objectives: strategy.objectives,
          channels: strategy.channels,
          brandVoice: strategy.brandVoice,
          usps: strategy.usps,
        }
      : null,
    generatedAds: drafts.map((draft) => ({
      source: "ai_generated" as const,
      id: draft.id,
      title: draft.title,
      kind: draft.kind,
      createdAt: draft.createdAt,
      hasMedia: draft.hasMedia,
    })),
    timeline: events.map((event) => ({
      id: event.id,
      actor: event.actor,
      action: event.action,
      detail: event.detail ?? "",
      visibility: event.visibility ?? "founder",
      fromStatus: event.fromStatus,
      toStatus: event.toStatus,
      createdAt: event.createdAt,
    })),
    activities: activities.map((activity) => ({
      id: activity.id,
      title: activity.title,
      status: activity.status,
      channel: activity.channel,
      publicationUrl: activity.publicationUrl,
      notes: activity.notes,
      completedAt: activity.completedAt,
    })),
    performance: performance.map((row) => ({
      id: row.id,
      metric: row.metric,
      value: row.value,
      source: row.source,
      evidenceUrl: row.evidenceUrl,
      note: row.note,
      reportedAt: row.reportedAt,
    })),
  }
}

/**
 * A dossier that never throws. The admin page must still open when one
 * enrichment read fails; the missing context is visible rather than a 500.
 */
export function buildFallbackDossier(request: AdCampaignRequestDoc): Awaited<ReturnType<typeof buildCampaignDossier>> {
  return {
    generatedAt: Date.now(),
    disclaimer: AD_ESTIMATE_DISCLAIMER,
    request: {
      id: request.id,
      status: request.status,
      priority: request.priority ?? "normal",
      submittedAt: request.submittedAt,
      updatedAt: request.updatedAt,
      executionMode: request.executionMode ?? "manual",
      business: request.business,
      promote: request.promote,
      audience: request.audience,
      preferences: request.preferences,
      assets: request.assets ?? [],
      creation: request.creation,
      proposal: request.proposal ?? null,
      payment: request.payment
        ? {
            status: request.payment.status,
            creditsCharged: request.payment.creditsCharged,
            chargedAt: request.payment.chargedAt,
            refundedAt: request.payment.refundedAt,
          }
        : null,
    },
    founder: { id: request.userId, name: "", email: "" },
    subject: {
      surface: request.purchaseSurface === "business" ? "business" : "project",
      businessId: request.businessId ?? null,
      label: request.business?.name ?? "",
      url: request.business?.liveUrl ?? "",
    },
    businessContext: null,
    redaction: { exclusions: [], note: "" },
    project: { source: "missing" as const, id: request.projectId },
    application: { source: "project_saved_data" as const, valueProposition: "", marketingPlan: "", targetUsers: "" },
    founderStrategy: null,
    generatedAds: [],
    timeline: [],
    activities: [],
    performance: [],
  }
}

export function dossierToHtml(dossier: Awaited<ReturnType<typeof buildCampaignDossier>>): string {
  const req = dossier.request
  const sections = [
    ["Subject", renderSubject(dossier)],
    ["Business profile", renderProfile(dossier.businessContext)],
    ["Website read", renderWebsite(dossier.businessContext)],
    ["Assessment", renderAssessment(dossier.businessContext)],
    ["Analytics", renderAnalytics(dossier.businessContext)],
    ["SEO", renderSeo(dossier.businessContext)],
    ["Growth & blog", renderGrowth(dossier.businessContext)],
    ["Campaign history", renderCampaignHistory(dossier.businessContext)],
    ["Team & applications", renderTeam(dossier.businessContext)],
    ["Founder's other projects", renderOtherProjects(dossier.businessContext)],
    ["What Atai never shares", renderRedaction(dossier.redaction)],
    ["Campaign request", jsonBlock({
      id: req.id,
      status: req.status,
      submittedAt: new Date(req.submittedAt).toISOString(),
      business: req.business,
      promote: req.promote,
      audience: req.audience,
      preferences: req.preferences,
      creation: req.creation,
    })],
    ["Proposal", req.proposal ? jsonBlock(req.proposal) : "<p>No quotation issued yet.</p>"],
    ["Payment", req.payment ? jsonBlock(req.payment) : "<p>Unpaid — submission does not charge credits.</p>"],
    ["Application (saved project data)", jsonBlock(dossier.application)],
    ["Founder strategy", dossier.founderStrategy ? jsonBlock(dossier.founderStrategy) : "<p>No saved strategy.</p>"],
    ["AI-generated ads (titles only)", jsonBlock(dossier.generatedAds)],
    ["Execution", jsonBlock(dossier.activities)],
    ["Performance (source-aware)", jsonBlock(dossier.performance)],
  ]
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"/><title>Campaign ${escapeHtml(req.id)}</title>
<style>
body{font-family:Georgia,serif;max-width:880px;margin:40px auto;padding:0 24px;color:#111;line-height:1.5}
h1{font-size:28px}h2{font-size:18px;margin-top:32px}
pre{background:#f6f6f4;padding:12px;overflow:auto;font-size:12px}
.note{font-size:13px;color:#555}
</style></head><body>
<p class="note">Atai campaign brief — print this page to save a PDF. ${escapeHtml(dossier.disclaimer)}</p>
<h1>${escapeHtml(req.business.name)}</h1>
<p>${escapeHtml(req.business.liveUrl)} · ${escapeHtml(req.id)} · ${escapeHtml(req.status)}</p>
${sections.map(([title, body]) => `<h2>${escapeHtml(String(title))}</h2>${body}`).join("\n")}
</body></html>`
}

function jsonBlock(value: unknown): string {
  return `<pre>${escapeHtml(JSON.stringify(value, null, 2))}</pre>`
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
}

function renderSubject(dossier: Awaited<ReturnType<typeof buildCampaignDossier>>): string {
  const subject = dossier.subject
  return [
    `<p><strong>${escapeHtml(subject.label)}</strong> · ${escapeHtml(subject.surface)} workspace</p>`,
    subject.url ? `<p>${escapeHtml(subject.url)}</p>` : "",
  ]
    .filter(Boolean)
    .join("")
}

function renderProfile(context: CampaignSubjectContext | null): string {
  const profile = context?.profile
  if (!profile) return "<p>No business profile on file.</p>"
  return (
    [
      keyValue("Name", profile.displayName),
      keyValue("Description", profile.description),
      keyValue("Target customers", profile.targetCustomers),
      profile.objectives.length
        ? `<p><strong>Objectives:</strong> ${escapeHtml(profile.objectives.join(", "))}</p>`
        : "",
    ]
      .filter(Boolean)
      .join("") || "<p>No business profile on file.</p>"
  )
}

function renderWebsite(context: CampaignSubjectContext | null): string {
  const website = context?.profile?.website
  if (!website) return "<p>No website read on file.</p>"
  return (
    [
      keyValue("Address", website.finalUrl),
      website.redirectedFrom ? keyValue("Redirected from", website.redirectedFrom) : "",
      keyValue("Pages read", website.pagesRead),
      keyValue("Characters read", website.charsRead),
      website.pages.length
        ? `<p><strong>Pages:</strong></p><ul>${website.pages
            .map(
              (page) =>
                `<li>${escapeHtml(page.url)}${page.title ? ` — ${escapeHtml(page.title)}` : ""}${
                  page.excerpt ? `<br/><span class="note">${escapeHtml(page.excerpt)}</span>` : ""
                }</li>`,
            )
            .join("")}</ul>`
        : "",
    ]
      .filter(Boolean)
      .join("") || "<p>No website read on file.</p>"
  )
}

function renderFindings(title: string, findings: Array<{ title: string; detail: string }>): string {
  if (findings.length === 0) return ""
  return `<p><strong>${escapeHtml(title)}:</strong></p><ul>${findings
    .map((finding) => `<li><strong>${escapeHtml(finding.title)}</strong> — ${escapeHtml(finding.detail)}</li>`)
    .join("")}</ul>`
}

function renderAssessment(context: CampaignSubjectContext | null): string {
  const assessment = context?.profile?.assessment
  if (!assessment) return "<p>No assessment on file.</p>"
  return (
    [
      keyValue("Understanding", assessment.understanding),
      keyValue("Current position", assessment.currentPosition),
      renderFindings("Strengths", assessment.strengths),
      renderFindings("Challenges", assessment.challenges),
      renderFindings("Growth opportunities", assessment.growthOpportunities),
      renderFindings("Technical opportunities", assessment.technicalOpportunities),
      renderFindings("Marketing opportunities", assessment.marketingOpportunities),
      assessment.priorities.length
        ? `<p><strong>Priorities:</strong></p><ul>${assessment.priorities
            .map(
              (priority) =>
                `<li><strong>${escapeHtml(priority.title)}</strong> — ${escapeHtml(priority.whyItMatters)}</li>`,
            )
            .join("")}</ul>`
        : "",
      assessment.actionPlan.length
        ? `<p><strong>Action plan:</strong></p>${assessment.actionPlan
            .map((group) => `<p><em>${escapeHtml(group.horizon)}</em></p>${bulletList(group.items)}`)
            .join("")}`
        : "",
      assessment.openQuestions.length
        ? `<p><strong>Open questions:</strong></p>${bulletList(assessment.openQuestions)}`
        : "",
    ]
      .filter(Boolean)
      .join("") || "<p>No assessment on file.</p>"
  )
}

function renderAnalytics(context: CampaignSubjectContext | null): string {
  const analytics = context?.analytics
  if (!analytics) return "<p>No analytics recorded for this site.</p>"
  return (
    [
      keyValue("Window", `${analytics.windowDays} days`),
      analytics.sampled
        ? `<p class="note">Sampled: the window held more events than the read cap, so numbers are a floor.</p>`
        : "",
      keyValue("Sessions", analytics.sessions),
      keyValue("Visitors", analytics.visitors),
      keyValue("Page views", analytics.pageViews),
      keyValue("Bounce rate", `${Math.round(analytics.bounceRate * 100)}%`),
      analytics.medianSessionMs !== null
        ? keyValue("Median session", `${Math.round(analytics.medianSessionMs / 1000)}s`)
        : "",
      analytics.topPages.length
        ? `<p><strong>Top pages:</strong></p><ul>${analytics.topPages
            .map((page) => `<li>${escapeHtml(page.path)} — ${page.views} views</li>`)
            .join("")}</ul>`
        : "",
      analytics.channels.length
        ? `<p><strong>Channels:</strong></p><ul>${analytics.channels
            .map((channel) => `<li>${escapeHtml(channel.channel)} — ${channel.sessions} sessions</li>`)
            .join("")}</ul>`
        : "",
      analytics.conversions.length
        ? `<p><strong>Conversions:</strong></p><ul>${analytics.conversions
            .map((conversion) => `<li>${escapeHtml(conversion.name)} — ${conversion.count}</li>`)
            .join("")}</ul>`
        : "",
      analytics.revenue.totalMinor !== null
        ? keyValue(
            "Revenue",
            `${(analytics.revenue.totalMinor / 100).toFixed(2)} ${analytics.revenue.currency ?? ""}`.trim(),
          )
        : "",
      analytics.signals.length ? `<p><strong>Signals:</strong></p>${bulletList(analytics.signals)}` : "",
    ]
      .filter(Boolean)
      .join("") || "<p>No analytics recorded for this site.</p>"
  )
}

function renderSeo(context: CampaignSubjectContext | null): string {
  const seo = context?.seo
  if (!seo) return "<p>No SEO audit on file.</p>"
  return (
    [
      keyValue("Pages crawled", seo.pagesCrawled),
      keyValue(
        "Score",
        `${seo.score.pass} pass / ${seo.score.fail} fail / ${seo.score.notObserved} not observed`,
      ),
      seo.findings.length
        ? `<p><strong>Failing findings:</strong></p><ul>${seo.findings
            .map(
              (finding) =>
                `<li><strong>${escapeHtml(finding.title)}</strong>${
                  finding.severity ? ` (${escapeHtml(finding.severity)})` : ""
                }${finding.detail ? ` — ${escapeHtml(finding.detail)}` : ""}</li>`,
            )
            .join("")}</ul>`
        : "",
      seo.report ? keyValue("Report summary", seo.report.summary) : "",
      seo.report?.issues.length
        ? `<p><strong>Issues:</strong></p><ul>${seo.report.issues
            .map((issue) => `<li><strong>${escapeHtml(issue.title)}</strong> — ${escapeHtml(issue.evidence)}</li>`)
            .join("")}</ul>`
        : "",
      seo.report?.opportunities.length
        ? `<p><strong>Opportunities:</strong></p>${bulletList(seo.report.opportunities)}`
        : "",
      seo.report?.nextSteps.length
        ? `<p><strong>Next steps:</strong></p>${bulletList(seo.report.nextSteps)}`
        : "",
    ]
      .filter(Boolean)
      .join("") || "<p>No SEO audit on file.</p>"
  )
}

function renderGrowth(context: CampaignSubjectContext | null): string {
  if (!context) return "<p>No growth records available.</p>"
  const { packages, blog } = context.growth
  return (
    [
      packages.length
        ? `<p><strong>Growth packages:</strong></p><ul>${packages
            .map(
              (pkg) =>
                `<li>${escapeHtml(pkg.packageName)} — ${escapeHtml(pkg.status)} · ${pkg.creditsPrice} credits · expert post: ${escapeHtml(pkg.expertPostState)}</li>`,
            )
            .join("")}</ul>`
        : "",
      blog.length
        ? `<p><strong>Blog posts:</strong></p><ul>${blog
            .map(
              (post) =>
                `<li>${escapeHtml(post.title)} — ${escapeHtml(post.status)}${
                  post.submittedAt ? ` · ${new Date(post.submittedAt).toISOString()}` : ""
                }</li>`,
            )
            .join("")}</ul>`
        : "",
    ]
      .filter(Boolean)
      .join("") || "<p>No growth packages or blog posts on file.</p>"
  )
}

function renderCampaignHistory(context: CampaignSubjectContext | null): string {
  if (!context) return "<p>No campaign history available.</p>"
  if (context.campaignHistory.length === 0) return "<p>No previous campaigns.</p>"
  return `<ul>${context.campaignHistory
    .map(
      (campaign) =>
        `<li>${escapeHtml(campaign.id)} — ${escapeHtml(campaign.status)} · ${escapeHtml(campaign.objective)} · ${campaign.creditsCharged} credits</li>`,
    )
    .join("")}</ul>`
}

function renderTeam(context: CampaignSubjectContext | null): string {
  if (!context) return "<p>No team context available.</p>"
  return (
    [
      context.members.length
        ? `<p><strong>Members:</strong></p><ul>${context.members
            .map(
              (member) =>
                `<li>${escapeHtml(member.name || member.email || "Member")} (${escapeHtml(member.email)}) — ${escapeHtml(member.role)}</li>`,
            )
            .join("")}</ul>`
        : "",
      context.applications.length
        ? `<p><strong>Applications:</strong></p><ul>${context.applications
            .map(
              (application) =>
                `<li>${escapeHtml(application.name)} — ${escapeHtml(application.kind)} · ${escapeHtml(application.primaryUrl)} · ${
                  application.hostVerified ? "verified" : "unverified"
                }</li>`,
            )
            .join("")}</ul>`
        : "",
      context.verifiedDomains.length
        ? `<p><strong>Verified domains:</strong></p><ul>${context.verifiedDomains
            .map(
              (domain) =>
                `<li>${escapeHtml(domain.hostname)}${
                  domain.verifiedAt ? ` · ${new Date(domain.verifiedAt).toISOString()}` : ""
                }</li>`,
            )
            .join("")}</ul>`
        : "",
    ]
      .filter(Boolean)
      .join("") || "<p>No members, applications or verified domains on file.</p>"
  )
}

function renderOtherProjects(context: CampaignSubjectContext | null): string {
  if (!context) return "<p>No project history available.</p>"
  if (context.otherProjects.length === 0) return "<p>No other projects.</p>"
  return `<ul>${context.otherProjects
    .map(
      (project) =>
        `<li>${escapeHtml(project.name)} — ${escapeHtml(project.stateLabel)}${
          project.liveUrl ? ` · ${escapeHtml(project.liveUrl)}` : ""
        }</li>`,
    )
    .join("")}</ul>`
}

function renderRedaction(redaction: { exclusions: string[]; note: string }): string {
  if (redaction.exclusions.length === 0) return "<p>No redaction manifest.</p>"
  return `<p>${escapeHtml(redaction.note)}</p><p><strong>What Atai never shares:</strong></p>${bulletList(
    redaction.exclusions,
  )}`
}

function keyValue(label: string, value: string | number | null | undefined): string {
  if (value === null || value === undefined || value === "") return ""
  return `<p><strong>${escapeHtml(label)}:</strong> ${escapeHtml(String(value))}</p>`
}

function bulletList(items: string[]): string {
  if (items.length === 0) return ""
  return `<ul>${items.map((item) => `<li>${escapeHtml(item)}</li>`).join("")}</ul>`
}
