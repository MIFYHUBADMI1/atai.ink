import type { IntakeView } from "./view"
import type {
  AssessmentFailureReason,
  AssessmentFinding,
  AssessmentRecommendation,
  BusinessAssessment,
  BusinessConnectionStatus,
  IntakeEngineRef,
  IntakeRunState,
  IntakeStageStatus,
} from "@/lib/types/business-intake"

/** A claimed run with no stage marked processing for this long is dead: a live
 *  run flips its first stage to `processing` within seconds of claiming. */
export const ZOMBIE_RUN_MS = 3 * 60_000
/** A run older than this is dead even if a stage is still marked `processing`.
 *  The routes that start a run budget `maxDuration = 300s`, so nothing can
 *  legitimately run longer than this. */
export const HARD_STALE_RUN_MS = 6 * 60_000

/**
 * Read a run claim against the stage flags it left behind. The single rule for
 * "is this run alive?" — the server uses it to reclaim a dead claim so a retry
 * is not blocked for ten minutes, and the profile uses it to keep polling a
 * live run (or offer a retry) instead of freezing on "Waiting to start".
 */
export function intakeRunState(
  run: { status?: string; at?: number } | undefined,
  stages: { website?: string; assessment?: string } = {},
  now = Date.now(),
): IntakeRunState {
  const startedAt = typeof run?.at === "number" ? run.at : undefined
  if (run?.status !== "processing" || startedAt === undefined) {
    return { active: false, stale: false, ...(startedAt !== undefined ? { startedAt } : {}) }
  }
  const age = now - startedAt
  const anyStageProcessing = stages.website === "processing" || stages.assessment === "processing"
  const stale = age > HARD_STALE_RUN_MS || (age > ZOMBIE_RUN_MS && !anyStageProcessing)
  return { active: !stale, stale, startedAt }
}

/**
 * Coerce whatever the browser was handed into a complete `IntakeView`.
 *
 * The server builds a full view (`buildIntakeView`), but the client also accepts
 * views from a poll and from a start response. A partial or older payload must
 * not replace a good view and crash the next render — every `setView` therefore
 * runs through here. Missing arrays become `[]`, an unknown status becomes the
 * neutral one, and a partial assessment result is filled out so `AssessmentReport`
 * never reads `undefined.length`.
 *
 * This module is imported by a Client Component, so it must stay free of
 * `server-only` and of runtime imports from server modules.
 *
 * @module lib/existing-business/intake-view
 */

const STAGE_STATUSES: readonly IntakeStageStatus[] = [
  "pending",
  "processing",
  "completed",
  "partially_completed",
  "failed",
  "skipped",
]

const CONNECTION_STATUSES: readonly BusinessConnectionStatus[] = [
  "not_connected",
  "guide_issued",
  "awaiting_app",
  "awaiting_domain",
  "verified",
  "stale",
  "revoked",
]

/** The status/run endpoint is `/intake` on both surfaces; the surrounding
 *  base is also used for domains, connection and reading. Passing `/api/...`
 *  to refresh used to return the project/business document, which looked like
 *  a brand-new intake and left the page stuck on "writing the first read". */
export function intakeApiFor(projectId: string, apiBase?: string): string {
  return `${apiBase ?? `/api/projects/${projectId}`}/intake`
}

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {}
}

function list<T>(value: unknown): T[] {
  return Array.isArray(value) ? (value as T[]) : []
}

function stageStatus(value: unknown, fallback: IntakeStageStatus = "pending"): IntakeStageStatus {
  return typeof value === "string" && (STAGE_STATUSES as readonly string[]).includes(value)
    ? (value as IntakeStageStatus)
    : fallback
}

function connectionStatus(value: unknown): BusinessConnectionStatus {
  return typeof value === "string" && (CONNECTION_STATUSES as readonly string[]).includes(value)
    ? (value as BusinessConnectionStatus)
    : "not_connected"
}

const FINDING_BASES: readonly AssessmentFinding["basis"][] = [
  "observed",
  "inferred",
  "owner_stated",
  "assumption",
]

const RECOMMENDATION_PRIORITIES: readonly AssessmentRecommendation["priority"][] = [
  "immediate",
  "short_term",
  "later",
]

const ACTION_HORIZONS: readonly BusinessAssessment["actionPlan"][number]["horizon"][] = [
  "immediate",
  "short_term",
  "later",
]

function text(value: unknown): string {
  return typeof value === "string" ? value : ""
}

function textList(value: unknown): string[] {
  return list(value).filter((item): item is string => typeof item === "string")
}

/** One finding. A stored row may be missing a field or carry a non-string; it
 *  becomes a safe finding rather than a render failure. */
function findingItem(value: unknown): AssessmentFinding | null {
  const row = record(value)
  const title = text(row.title).trim()
  const detail = text(row.detail).trim()
  if (!title && !detail) return null
  const basis = FINDING_BASES.includes(row.basis as AssessmentFinding["basis"])
    ? (row.basis as AssessmentFinding["basis"])
    : "assumption"
  const evidence = text(row.evidence).trim()
  return {
    title: title || "Untitled finding",
    detail,
    basis,
    ...(evidence ? { evidence } : {}),
  }
}

function findingList(value: unknown): AssessmentFinding[] {
  return list(value)
    .map(findingItem)
    .filter((item): item is AssessmentFinding => item !== null)
}

function recommendationItem(value: unknown): AssessmentRecommendation | null {
  const row = record(value)
  const title = text(row.title).trim()
  if (!title) return null
  const priority = RECOMMENDATION_PRIORITIES.includes(
    row.priority as AssessmentRecommendation["priority"],
  )
    ? (row.priority as AssessmentRecommendation["priority"])
    : "short_term"
  const needs = text(row.needs).trim()
  return {
    title,
    explanation: text(row.explanation),
    whyItMatters: text(row.whyItMatters),
    expectedOutcome: text(row.expectedOutcome),
    priority,
    ataiSection: text(row.ataiSection),
    route: text(row.route),
    executableNow: row.executableNow === true,
    ...(needs ? { needs } : {}),
  }
}

function recommendationList(value: unknown): AssessmentRecommendation[] {
  return list(value)
    .map(recommendationItem)
    .filter((item): item is AssessmentRecommendation => item !== null)
}

function actionPlanList(value: unknown): BusinessAssessment["actionPlan"] {
  return list(value).flatMap((entry) => {
    const row = record(entry)
    if (!ACTION_HORIZONS.includes(row.horizon as BusinessAssessment["actionPlan"][number]["horizon"])) {
      return []
    }
    return [
      {
        horizon: row.horizon as BusinessAssessment["actionPlan"][number]["horizon"],
        items: textList(row.items),
      },
    ]
  })
}

export function completeEngineRef(value: unknown): IntakeEngineRef | undefined {
  const row = record(value)
  const tierId = text(row.tierId).trim()
  const tierName = text(row.tierName).trim()
  const modelId = text(row.modelId).trim()
  if (!tierId && !tierName && !modelId) return undefined
  return {
    tierId,
    tierName,
    modelId,
    ...(typeof row.creditsPerMessage === "number" && Number.isFinite(row.creditsPerMessage)
      ? { creditsPerMessage: row.creditsPerMessage }
      : {}),
  }
}

function stageError(value: unknown): IntakeView["assessment"]["error"] | undefined {
  const error = record(value)
  if (typeof error.code !== "string" || typeof error.message !== "string") return undefined
  return {
    code: error.code,
    message: error.message,
    ...(typeof error.detail === "string" ? { detail: error.detail } : {}),
    ...(typeof error.reason === "string" ? { reason: error.reason as AssessmentFailureReason } : {}),
  }
}

/** Fill a stored (possibly older or partial) assessment result into the shape
 * the report renders, without inventing findings. `undefined` means the value
 * was not an object at all. */
export function completeAssessmentResult(value: unknown): BusinessAssessment | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) return undefined
  const result = record(value)
  const evidence = record(result.evidence)
  return {
    generatedAt: typeof result.generatedAt === "number" ? result.generatedAt : 0,
    evidence: {
      websiteAnalysed: evidence.websiteAnalysed === true,
      pagesCrawled: typeof evidence.pagesCrawled === "number" ? evidence.pagesCrawled : 0,
      ownerDescription: evidence.ownerDescription === true,
      domainVerified: evidence.domainVerified === true,
    },
    understanding: text(result.understanding),
    currentPosition: text(result.currentPosition),
    strengths: findingList(result.strengths),
    challenges: findingList(result.challenges),
    growthOpportunities: findingList(result.growthOpportunities),
    technicalOpportunities: findingList(result.technicalOpportunities),
    marketingOpportunities: findingList(result.marketingOpportunities),
    priorities: recommendationList(result.priorities),
    actionPlan: actionPlanList(result.actionPlan),
    openQuestions: textList(result.openQuestions),
  }
}

function completeAssessment(value: unknown): IntakeView["assessment"] {
  const assessment = record(value)
  const result = completeAssessmentResult(assessment.result)
  const error = stageError(assessment.error)
  return {
    status: stageStatus(assessment.status),
    ...(typeof assessment.generatedAt === "number" ? { generatedAt: assessment.generatedAt } : {}),
    ...(completeEngineRef(assessment.engine) ? { engine: completeEngineRef(assessment.engine) } : {}),
    ...(error ? { error } : {}),
    ...(result ? { result } : {}),
  }
}

export function completeIntakeView(value: unknown): IntakeView {
  const view = record(value)
  const website = record(view.website)
  const claim = record(view.claim)
  const domain = record(view.domain)
  const connection = record(view.connection)
  const run = record(view.run)
  const websiteError = stageError(website.error)

  return {
    startingPoint: view.startingPoint === "existing_business" ? "existing_business" : "from_scratch",
    ...(typeof view.displayName === "string" ? { displayName: view.displayName } : {}),
    ...(typeof view.description === "string" ? { description: view.description } : {}),
    ...(typeof view.targetCustomers === "string" ? { targetCustomers: view.targetCustomers } : {}),
    ...(typeof view.additionalContext === "string" ? { additionalContext: view.additionalContext } : {}),
    objectives: list<Record<string, unknown>>(view.objectives)
      .filter((objective) => typeof objective?.id === "string")
      .map((objective) => ({
        id: String(objective.id),
        label: typeof objective.label === "string" ? objective.label : String(objective.id),
      })),
    overall: stageStatus(view.overall),
    run: {
      active: run.active === true,
      stale: run.stale === true,
      ...(typeof run.startedAt === "number" ? { startedAt: run.startedAt } : {}),
    },
    website: {
      submitted: website.submitted === true,
      analyzed: website.analyzed === true,
      ...(typeof website.url === "string" ? { url: website.url } : {}),
      ...(typeof website.pagesCrawled === "number" ? { pagesCrawled: website.pagesCrawled } : {}),
      ...(typeof website.fromCache === "boolean" ? { fromCache: website.fromCache } : {}),
      status: stageStatus(website.status, "skipped"),
      ...(websiteError ? { error: websiteError } : {}),
    },
    claim: {
      ...(typeof claim.hostname === "string" ? { hostname: claim.hostname } : {}),
      state: claim.state === "yours" || claim.state === "held_by_other" ? claim.state : "unclaimed",
    },
    domain: {
      ...(typeof domain.hostname === "string" ? { hostname: domain.hostname } : {}),
      records: list<IntakeView["domain"]["records"][number]>(domain.records).filter(
        (row) => row && typeof row === "object" && typeof row.id === "string",
      ),
      verified: domain.verified === true,
    },
    connection: {
      status: connectionStatus(connection.status),
      label: typeof connection.label === "string" ? connection.label : "Not connected",
      ...(typeof connection.firstSeenAt === "number" ? { firstSeenAt: connection.firstSeenAt } : {}),
      ...(typeof connection.lastSeenAt === "number" ? { lastSeenAt: connection.lastSeenAt } : {}),
      ...(typeof connection.guideIssuedAt === "number" ? { guideIssuedAt: connection.guideIssuedAt } : {}),
    },
    assessment: completeAssessment(view.assessment),
  }
}
