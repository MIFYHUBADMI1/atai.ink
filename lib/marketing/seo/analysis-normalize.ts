import type {
  SeoAnalysisIssue,
  SeoAnalysisMostCritical,
  SeoAnalysisPriority,
  SeoAnalysisReport,
} from "@/lib/types/db"

/**
 * A stored AI report is untrusted data.
 *
 * `parseSeoAnalysis` guarantees the shape when it writes, but a row written by
 * an older version — or a partially applied update — can still carry a missing
 * list. Every consumer reads `issues`, `risks`, `whereToWork` and `nextSteps`
 * with `.forEach`/`.map`, so one missing list is a page-wide crash. Normalise
 * on read instead of trusting the document.
 */

function text(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback
}

function ids(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((id): id is string => typeof id === "string") : []
}

function severity(value: unknown): SeoAnalysisIssue["severity"] {
  return value === "critical" || value === "high" || value === "medium" || value === "low"
    ? value
    : "medium"
}

function normalizeIssue(input: unknown): SeoAnalysisIssue | null {
  if (!input || typeof input !== "object") return null
  const issue = input as Record<string, unknown>
  const pages = Array.isArray(issue.pages)
    ? issue.pages.filter((page): page is string => typeof page === "string")
    : []
  return {
    title: text(issue.title, "An unverified SEO problem needs checking"),
    severity: severity(issue.severity),
    evidence: text(issue.evidence),
    whyItMatters: text(issue.whyItMatters),
    action: text(issue.action),
    findingIds: ids(issue.findingIds),
    ...(pages.length > 0 ? { pages } : {}),
  }
}

function normalizePriority(input: unknown): SeoAnalysisPriority | null {
  if (!input || typeof input !== "object") return null
  const priority = input as Record<string, unknown>
  return {
    area: text(priority.area),
    why: text(priority.why),
    action: text(priority.action),
    findingIds: ids(priority.findingIds),
  }
}

export function normalizeSeoAnalysis(
  input: SeoAnalysisReport | null | undefined,
): SeoAnalysisReport | null {
  if (!input || typeof input !== "object") return null

  const criticalInput =
    input.mostCriticalFinding && typeof input.mostCriticalFinding === "object"
      ? input.mostCriticalFinding
      : ({} as Partial<SeoAnalysisMostCritical>)
  const critical: SeoAnalysisMostCritical = {
    title: text(criticalInput.title, "The most critical problem could not be ranked safely"),
    whyItMatters: text(criticalInput.whyItMatters),
    evidence: text(criticalInput.evidence),
    action: text(criticalInput.action),
    findingIds: ids(criticalInput.findingIds),
  }

  return {
    headline: text(input.headline),
    verdict: text(input.verdict),
    scoreExplanation: text(input.scoreExplanation),
    mostCriticalFinding: critical,
    issues: Array.isArray(input.issues)
      ? input.issues.map(normalizeIssue).filter((issue): issue is SeoAnalysisIssue => issue !== null)
      : [],
    risks: Array.isArray(input.risks)
      ? input.risks.filter((risk): risk is string => typeof risk === "string")
      : [],
    whereToWork: Array.isArray(input.whereToWork)
      ? input.whereToWork
          .map(normalizePriority)
          .filter((priority): priority is SeoAnalysisPriority => priority !== null)
      : [],
    nextSteps: Array.isArray(input.nextSteps)
      ? input.nextSteps.filter((step): step is string => typeof step === "string")
      : [],
  }
}
