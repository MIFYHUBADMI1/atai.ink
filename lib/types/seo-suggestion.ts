import type { ObjectId } from "mongodb"

import type { SeoAuditScore, SeoFinding, SeoSearchVisibility } from "@/lib/types/db"

/**
 * A persistent co-founder suggestion file for the SEO & conversion journey.
 *
 * It is deliberately separate from the chat transcript: the founder can reopen
 * it, the evidence used is recorded, and a repeated click cannot create a
 * second file for the same request and evidence snapshot.
 */

export type SeoSuggestionScope = "page" | "site" | "focus" | "custom"

export type SeoSuggestionStatus = "queued" | "generating" | "completed" | "failed"

/** Generation never executes work. It only records the plan's approval state. */
export type SeoSuggestionImplementationStatus =
  | "proposed"
  | "awaiting_approval"
  | "approved"
  | "in_progress"
  | "completed"
  | "blocked"

export type SeoSuggestionEvidenceType =
  | "website_reading"
  | "seo_audit"
  | "search_sample"
  | "analytics"
  | "assessment"

export type SeoSuggestionEvidenceCompleteness = "complete" | "sampled" | "partial" | "unavailable"

export interface SeoSuggestionEvidenceSource {
  type: SeoSuggestionEvidenceType
  label: string
  sourceId?: string
  collectedAt?: number
  pagePath?: string
  windowDays?: number
  completeness: SeoSuggestionEvidenceCompleteness
  note?: string
}

export interface SeoSuggestionReadingEvidence {
  capturedAt: number
  pagesRead: number
  pages: Array<{ url: string; title?: string; headings: string[]; excerpt?: string }>
}

export interface SeoSuggestionAssessmentEvidence {
  generatedAt: number
  understanding: string
  currentPosition?: string
  priorities: Array<{ title: string; priority: string; whyItMatters: string }>
  openQuestions: string[]
}

export interface SeoSuggestionAuditEvidence {
  id: string
  createdAt: number
  score: { pass: number; fail: number; notObserved: number }
  auditScore?: SeoAuditScore
  pagesCrawled: number
  findings: SeoFinding[]
  searchVisibility?: SeoSearchVisibility
}

export interface SeoSuggestionAnalyticsEvidence {
  since: number
  lastEventAt?: number
  windowDays: number
  sampled: boolean
  sessions: number
  pageViews: number
  visitors: number
  conversionRate: number
  pages: Array<{
    path: string
    views: number
    visitors: number
    exits: number
    exitRate: number
    conversions: number
    converters: number
    conversionRate: number
  }>
}

export interface SeoSuggestionReportPageEvidence {
  path: string
  url: string
  priority: "high" | "medium" | "low"
  search: "seen" | "not_seen" | "unknown"
  views: number
  visitors: number
  exits: number
  exitRate: number
  conversionRate: number
  findings: SeoFinding[]
  rootCause: string
  fix: string
}

export interface SeoSuggestionReportEvidence {
  generatedAt: number
  biggestBottleneck: string
  pages: SeoSuggestionReportPageEvidence[]
  siteWideFindings: SeoFinding[]
  limitations: string[]
  overallPrompt: string
}

export interface SeoSuggestionOpportunityEvidence {
  id: string
  title: string
  category: string
  priority: "high" | "medium" | "low"
  discovered: string
  evidence: string[]
  whyItMatters: string
  whatToImprove: string
  pages: string[]
  scope: "page" | "site"
}

export interface SeoSuggestionEvidence {
  capturedAt: number
  hostname: string
  verified: boolean
  sources: SeoSuggestionEvidenceSource[]
  opportunities: SeoSuggestionOpportunityEvidence[]
  reading?: SeoSuggestionReadingEvidence
  assessment?: SeoSuggestionAssessmentEvidence
  audit?: SeoSuggestionAuditEvidence
  analytics?: SeoSuggestionAnalyticsEvidence
  report?: SeoSuggestionReportEvidence
}

export interface SeoSuggestionDoc {
  _id?: ObjectId
  id: string
  businessId: string
  projectId: string
  /** The member who requested the file and whose credits paid for the turn. */
  userId: string
  scope: SeoSuggestionScope
  pagePath?: string
  focus?: string
  request: string
  requestKey: string
  title: string
  status: SeoSuggestionStatus
  implementationStatus: SeoSuggestionImplementationStatus
  conversationId?: string
  content?: string
  error?: string
  attempts: number
  /** Token for the run that currently owns this file. Every write a run makes
   * is filtered by it, so a slow or resurrected worker cannot complete a newer
   * attempt or mark a newer run failed. */
  attemptId?: string
  evidence: SeoSuggestionEvidence
  createdAt: number
  updatedAt: number
  startedAt?: number
  completedAt?: number
}

/** List projection. The full file and evidence are loaded on demand. */
export interface SeoSuggestionSummary {
  id: string
  scope: SeoSuggestionScope
  pagePath?: string
  focus?: string
  title: string
  status: SeoSuggestionStatus
  implementationStatus: SeoSuggestionImplementationStatus
  error?: string
  createdAt: number
  updatedAt: number
  completedAt?: number
}
