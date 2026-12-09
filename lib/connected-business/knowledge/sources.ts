import "server-only"

import {
  assistantConversationsCol,
  businessKnowledgeDocumentsCol,
  connectedApplicationsCol,
  cofounderConversationsCol,
  seoAuditsCol,
} from "@/lib/db/collections"
import type { MirrorProject } from "@/lib/types/project"
import type {
  KnowledgeSource,
  KnowledgeVisibility,
  SyncableKnowledgeSource,
} from "@/lib/types/business-knowledge"

/**
 * Turn Atai's existing business evidence into knowledge documents.
 *
 * Every derived source has a stable `sourceKey`, so syncing twice replaces the
 * document instead of duplicating it. Saved conversations are the exception:
 * they are private to the member who synced them and never become shared
 * business knowledge.
 *
 * @module lib/connected-business/knowledge/sources
 */

export interface KnowledgeDraft {
  source: KnowledgeSource
  sourceKey: string
  title: string
  description?: string
  url?: string
  text: string
  visibility: KnowledgeVisibility
  ownerUserId?: string
  fileName?: string
  mimeType?: string
  sizeBytes?: number
}

function findingLines(label: string, items: Array<{ title: string; detail: string; evidence?: string; basis?: string }>): string[] {
  if (items.length === 0) return []
  return [`${label}:`, ...items.map((item) => `- ${item.title}: ${item.detail}${item.evidence ? ` (evidence: ${item.evidence})` : ""}${item.basis ? ` [${item.basis}]` : ""}`)]
}

export function assessmentText(project: MirrorProject): string | null {
  const assessment = project.intake?.assessment?.result
  if (!assessment) return null
  const sections: string[] = [
    `Business assessment for ${project.intake?.displayName ?? project.name}`,
    `Generated ${new Date(assessment.generatedAt).toISOString().slice(0, 10)}`,
    "",
    "Understanding:",
    assessment.understanding,
    "",
    "Current position:",
    assessment.currentPosition,
    "",
    ...findingLines("Strengths", assessment.strengths ?? []),
    ...findingLines("Challenges", assessment.challenges ?? []),
    ...findingLines("Growth opportunities", assessment.growthOpportunities ?? []),
    ...findingLines("Technical opportunities", assessment.technicalOpportunities ?? []),
    ...findingLines("Marketing opportunities", assessment.marketingOpportunities ?? []),
  ]
  if (assessment.priorities?.length) {
    sections.push("", "Priorities:")
    for (const priority of assessment.priorities) {
      sections.push(`- ${priority.title} (${priority.priority}): ${priority.explanation}`)
      sections.push(`  Why it matters: ${priority.whyItMatters}`)
      sections.push(`  Expected outcome: ${priority.expectedOutcome}`)
    }
  }
  for (const group of assessment.actionPlan ?? []) {
    if (group.items.length) sections.push("", `${group.horizon} action plan:`, ...group.items.map((item) => `- ${item}`))
  }
  if (assessment.openQuestions?.length) {
    sections.push("", "Open questions:", ...assessment.openQuestions.map((question) => `- ${question}`))
  }
  return sections.join("\n").trim()
}

function websiteDrafts(project: MirrorProject): KnowledgeDraft[] {
  const reading = project.intake?.website?.reading
  if (!reading) return []
  const drafts: KnowledgeDraft[] = []
  for (const page of reading.pages ?? []) {
    const text = [
      `Page: ${page.url}`,
      page.title ? `Title: ${page.title}` : "",
      page.headings?.length ? `Headings: ${page.headings.join(" | ")}` : "",
      "",
      page.excerpt ?? "",
    ]
      .filter(Boolean)
      .join("\n")
      .trim()
    if (text.length < 40) continue
    drafts.push({
      source: "website",
      sourceKey: `website:page:${page.url}`,
      title: page.title?.trim() || page.url,
      description: "Page read from the business website.",
      url: page.url,
      text,
      visibility: "business",
    })
  }
  if (drafts.length === 0 && reading.digest?.trim()) {
    drafts.push({
      source: "website",
      sourceKey: "website:read",
      title: `${project.intake?.displayName ?? project.name} website read`,
      description: "The website evidence Atai read for this business.",
      url: reading.finalUrl ?? reading.redirectedFrom ?? project.intake?.website?.url,
      text: reading.digest,
      visibility: "business",
    })
  }
  return drafts
}

function applicationDrafts(applications: Array<{
  id: string
  name: string
  kind: string
  primaryUrl: string
  hostname: string
  hostVerified: boolean
  createdAt: number
}>): KnowledgeDraft[] {
  return applications.map((application) => ({
    source: "applications" as const,
    sourceKey: `application:${application.id}`,
    title: application.name,
    description: "Application or subdomain this business runs.",
    url: application.primaryUrl,
    text: [
      `Application: ${application.name}`,
      `Kind: ${application.kind}`,
      `Address: ${application.primaryUrl}`,
      `Hostname: ${application.hostname}`,
      `Domain proved: ${application.hostVerified ? "yes" : "no"}`,
      `Added: ${new Date(application.createdAt).toISOString().slice(0, 10)}`,
    ].join("\n"),
    visibility: "business" as const,
  }))
}

function seoAuditDrafts(audits: Array<{
  id: string
  url: string
  score?: { pass: number; fail: number; notObserved: number }
  auditScore?: { value: number | null }
  findings?: Array<{ label: string; status: string; observed?: string; note?: string }>
  analysis?: {
    headline: string
    verdict: string
    issues?: Array<{ title: string; severity: string; evidence: string; action: string }>
    nextSteps?: string[]
  }
  recommendations?: Array<{ title: string; action: string; whyItMatters: string }>
  createdAt: number
}>): KnowledgeDraft[] {
  return audits.map((audit) => {
    const sections = [
      `SEO audit for ${audit.url}`,
      `Run ${new Date(audit.createdAt).toISOString().slice(0, 10)}`,
      `Score: ${audit.auditScore?.value ?? "not measured"} / 100`,
      `Checks: ${audit.score?.pass ?? 0} passed, ${audit.score?.fail ?? 0} failed, ${audit.score?.notObserved ?? 0} not observed`,
      "",
      "Findings:",
      ...(audit.findings ?? []).slice(0, 80).map((finding) => `- ${finding.label} (${finding.status}): ${finding.observed ?? finding.note ?? ""}`),
    ]
    if (audit.analysis) {
      sections.push(
        "",
        `AI analysis: ${audit.analysis.headline}`,
        audit.analysis.verdict,
        ...(audit.analysis.issues ?? []).slice(0, 20).map((issue) => `- ${issue.title} (${issue.severity}): ${issue.evidence} → ${issue.action}`),
        ...(audit.analysis.nextSteps?.length ? ["", "Next steps:", ...audit.analysis.nextSteps.map((step) => `- ${step}`)] : []),
      )
    }
    if (audit.recommendations?.length) {
      sections.push("", "Recommendations:")
      for (const recommendation of audit.recommendations.slice(0, 20)) {
        sections.push(`- ${recommendation.title}: ${recommendation.action} (${recommendation.whyItMatters})`)
      }
    }
    return {
      source: "seo_audit" as const,
      sourceKey: `seo_audit:${audit.id}`,
      title: `SEO audit — ${new Date(audit.createdAt).toISOString().slice(0, 10)}`,
      description: "Completed SEO audit findings and analysis.",
      url: audit.url,
      text: sections.join("\n"),
      visibility: "business" as const,
    }
  })
}

function conversationDrafts(input: {
  businessId: string
  projectId: string
  userId: string
  assistant: Array<{ id: string; title: string; messages: Array<{ role: string; content: string }>; updatedAt: number }>
  cofounder: Array<{ id: string; title?: string; messages: Array<{ role: string; content: string }>; updatedAt: number }>
}): KnowledgeDraft[] {
  const drafts: KnowledgeDraft[] = []
  for (const conversation of input.assistant) {
    const text = conversation.messages
      .filter((message) => message.content.trim())
      .map((message) => `${message.role === "user" ? "Founder" : "Atai"}: ${message.content.trim()}`)
      .join("\n\n")
    if (text.length < 80) continue
    drafts.push({
      source: "conversation",
      sourceKey: `conversation:assistant:${conversation.id}`,
      title: conversation.title || "Saved specialist conversation",
      description: "Saved conversation with an Atai specialist. Private to you.",
      text,
      visibility: "private",
      ownerUserId: input.userId,
    })
  }
  for (const conversation of input.cofounder) {
    const text = conversation.messages
      .filter((message) => (message.role === "user" || message.role === "assistant") && message.content.trim())
      .map((message) => `${message.role === "user" ? "Founder" : "Atai"}: ${message.content.trim()}`)
      .join("\n\n")
    if (text.length < 80) continue
    drafts.push({
      source: "conversation",
      sourceKey: `conversation:cofounder:${conversation.id}`,
      title: conversation.title || "Saved co-founder conversation",
      description: "Saved co-founder conversation. Private to you.",
      text,
      visibility: "private",
      ownerUserId: input.userId,
    })
  }
  return drafts
}

export async function collectKnowledgeSourceDrafts(input: {
  source: SyncableKnowledgeSource
  businessId: string
  project: MirrorProject
  userId: string
}): Promise<KnowledgeDraft[]> {
  const { source, businessId, project, userId } = input
  if (source === "website") return websiteDrafts(project)
  if (source === "assessment") {
    const text = assessmentText(project)
    if (!text) return []
    return [
      {
        source: "assessment",
        sourceKey: "assessment",
        title: "Business assessment",
        description: "The co-founder's understanding, priorities and action plan.",
        url: project.intake?.website?.url,
        text,
        visibility: "business",
      },
    ]
  }
  if (source === "applications") {
    const applications = await (await connectedApplicationsCol())
      .find({ businessId, archivedAt: null })
      .sort({ createdAt: 1 })
      .toArray()
    return applicationDrafts(applications)
  }
  if (source === "seo_audit") {
    const audits = await (await seoAuditsCol())
      .find({ projectId: project.id, status: "completed" })
      .sort({ createdAt: -1 })
      .limit(5)
      .toArray()
    return seoAuditDrafts(audits)
  }
  if (source === "conversation") {
    const [assistant, cofounder] = await Promise.all([
      (await assistantConversationsCol()).find({ businessId, userId }).sort({ updatedAt: -1 }).limit(10).toArray(),
      (await cofounderConversationsCol()).find({ activeProjectId: project.id, userId }).sort({ updatedAt: -1 }).limit(10).toArray(),
    ])
    return conversationDrafts({ businessId, projectId: project.id, userId, assistant, cofounder })
  }
  return []
}

/** What each source could contribute right now, before anything is indexed. */
export async function knowledgeSourceAvailability(input: {
  businessId: string
  project: MirrorProject
  userId: string
}): Promise<Record<SyncableKnowledgeSource, number>> {
  const { businessId, project, userId } = input
  const reading = project.intake?.website?.reading
  const [applications, audits, assistant, cofounder] = await Promise.all([
    (await connectedApplicationsCol()).countDocuments({ businessId, archivedAt: null }),
    (await seoAuditsCol()).countDocuments({ projectId: project.id, status: "completed" }),
    (await assistantConversationsCol()).countDocuments({ businessId, userId }),
    (await cofounderConversationsCol()).countDocuments({ activeProjectId: project.id, userId }),
  ])
  return {
    website: reading?.pages?.length ? reading.pages.length : reading?.digest ? 1 : 0,
    assessment: project.intake?.assessment?.result ? 1 : 0,
    applications,
    seo_audit: audits,
    conversation: assistant + cofounder,
  }
}

/** Remove derived documents that a fresh sync did not produce. Uploads and
 * notes are never removed by a sync. */
export async function pruneSourceDocuments(input: {
  businessId: string
  source: SyncableKnowledgeSource
  keepSourceKeys: ReadonlySet<string>
  userId: string
  privateSource: boolean
}): Promise<number> {
  const filter: Record<string, unknown> = { businessId: input.businessId, source: input.source }
  if (input.privateSource) filter.ownerUserId = input.userId
  const docs = await (await businessKnowledgeDocumentsCol()).find(filter, { projection: { id: 1, sourceKey: 1 } }).toArray()
  const stale = docs.filter((doc) => !input.keepSourceKeys.has(doc.sourceKey))
  if (stale.length === 0) return 0
  const ids = stale.map((doc) => doc.id)
  const { businessKnowledgeChunksCol } = await import("@/lib/db/collections")
  await Promise.all([
    (await businessKnowledgeDocumentsCol()).deleteMany({ businessId: input.businessId, id: { $in: ids } }),
    (await businessKnowledgeChunksCol()).deleteMany({ businessId: input.businessId, documentId: { $in: ids } }),
  ])
  return stale.length
}
