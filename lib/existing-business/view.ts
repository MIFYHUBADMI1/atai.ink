import "server-only"

/**
 * The founder-facing shape of an existing-business profile (Phase 1 Part G,
 * Phase 1.5 Part 10). Kept in one place so the intake screen, the workspace
 * panel and the co-founder all report the same three distinct states:
 *
 *   website submitted  ≠  website analyzed  ≠  domain verified
 *
 * Nothing in here invents a status: a stage that has not run reports as
 * pending/skipped/failed with the message the run actually recorded.
 */

import { hostnameOfUrl } from "@/lib/domain/host"
import { toDomainView, type DomainView } from "@/lib/domain/service"
import {
  businessStartingPointOf,
  type AssessmentFailureReason,
  type BusinessAssessment,
  type BusinessObjectiveId,
  type BusinessConnectionStatus,
  type BusinessDomainDoc,
  type IntakeEngineRef,
  type IntakeRunState,
  type IntakeStageStatus,
} from "@/lib/types/business-intake"
import { CONNECTION_STATUS_LABEL, businessConnectionStatus } from "@/lib/connected-business/status"
import type { MirrorProject } from "@/lib/types/project"
import { objectiveLabel } from "./objectives"
import { intakeProgress } from "./intake"
import { completeAssessmentResult, completeEngineRef, intakeRunState } from "./intake-view"

export { intakeStatusLabel } from "./stage-labels"

export interface IntakeView {
  startingPoint: "from_scratch" | "existing_business"
  displayName?: string
  description?: string
  targetCustomers?: string
  additionalContext?: string
  objectives: Array<{ id: string; label: string }>
  overall: IntakeStageStatus
  /** Whether a background run is executing, and whether an existing claim is
   *  dead. Lets the profile keep polling a live run (or offer a retry) instead
   *  of freezing on "Waiting to start" while a claim is held. */
  run?: IntakeRunState
  /** The three states the spec insists stay separate. */
  website: {
    submitted: boolean
    analyzed: boolean
    url?: string
    pagesCrawled?: number
    fromCache?: boolean
    status: IntakeStageStatus
    error?: { code: string; message: string; detail?: string }
  }
  /** Who holds this business, as far as this account is allowed to know. */
  claim: {
    hostname?: string
    state: "unclaimed" | "yours" | "held_by_other"
  }
  domain: {
    hostname?: string
    /** Only the domains belonging to this business, tokens included because
     * every caller of this view is session-authenticated and ownership-checked. */
    records: DomainView[]
    verified: boolean
  }
  /** Whether the founder's own application has actually reached Atai. Derived
   * from recorded calls plus domain proof — never assumed from a submitted URL. */
  connection: {
    status: BusinessConnectionStatus
    label: string
    firstSeenAt?: number
    lastSeenAt?: number
    guideIssuedAt?: number
  }
  assessment: {
    status: IntakeStageStatus
    generatedAt?: number
    attemptedAt?: number
    /** The engine that ran (or failed to run) this read. */
    engine?: IntakeEngineRef
    error?: { code: string; message: string; detail?: string; reason?: AssessmentFailureReason }
    /** The assessment itself, or null when it has not been produced. */
    result?: BusinessAssessment
  }
}

/** Only a failure worth showing, and only while the stage is in a failed state. */
const STAGE_STATUSES: readonly IntakeStageStatus[] = [
  "pending",
  "processing",
  "completed",
  "partially_completed",
  "failed",
  "skipped",
]

const FAILURE_REASONS: readonly AssessmentFailureReason[] = [
  "timeout",
  "model_unavailable",
  "rate_limited",
  "provider_error",
  "rejected",
  "format",
  "unknown",
]

function viewRecord(value: unknown): Record<string, unknown> | undefined {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined
}

function viewText(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() ? value : undefined
}

function viewNumber(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) ? value : undefined
}

function viewStageStatus(value: unknown, fallback: IntakeStageStatus = "pending"): IntakeStageStatus {
  return STAGE_STATUSES.includes(value as IntakeStageStatus) ? (value as IntakeStageStatus) : fallback
}

function viewFailureReason(value: unknown): AssessmentFailureReason | undefined {
  return FAILURE_REASONS.includes(value as AssessmentFailureReason)
    ? (value as AssessmentFailureReason)
    : undefined
}

/** Only a failure worth showing, and only while the stage is in a failed state. */
function stageError(stage: unknown) {
  const record = viewRecord(stage)
  if (!record) return undefined
  const status = viewStageStatus(record.status)
  if (status !== "failed" && status !== "partially_completed") return undefined
  const code = viewText(record.errorCode)
  const message = viewText(record.errorMessage)
  if (!code || !message) return undefined
  const detail = viewText(record.errorDetail)
  const reason = viewFailureReason(record.errorReason)
  return {
    code,
    message,
    ...(detail ? { detail } : {}),
    ...(reason ? { reason } : {}),
  }
}

/**
 * The address Atai actually read, as a hostname: the typed address, or where it
 * ended up after redirects. The domain step verifies THIS site by default — a
 * verified address the read does not describe is a mismatch, not a detail.
 */
export function readHostnameOf(project: MirrorProject): string | undefined {
  return (
    hostnameOfUrl(project.intake?.website?.url) ?? hostnameOfUrl(project.intake?.website?.reading?.finalUrl)
  )
}

/**
 * The stored intake is normalised on read. This view is rendered on the server
 * and then handed to Client Components, so a field written by an older parser
 * (an object where a string belongs, a missing array) must not become a render
 * failure — it becomes an empty or default value the UI can draw.
 */
export function buildIntakeView(project: MirrorProject, domains: BusinessDomainDoc[] = []): IntakeView {
  const intake = project.intake
  const startingPoint = businessStartingPointOf(project)
  const readHostname = readHostnameOf(project)
  const domainDocs = Array.isArray(domains) ? domains : []
  const views = domainDocs
    .filter((doc): doc is BusinessDomainDoc => Boolean(doc) && typeof doc === "object")
    .map((doc) => toDomainView(doc, { includeToken: true, readHostname }))
  const verifiedRecord = views.find((view) => view.status === "verified")
  const storedConnection = viewRecord(project.connection) ? project.connection : undefined
  const firstSeenAt = viewNumber(storedConnection?.firstSeenAt)
  const lastSeenAt = viewNumber(storedConnection?.lastSeenAt)
  const guideIssuedAt = viewNumber(storedConnection?.guideIssuedAt)
  const connection = storedConnection
    ? {
        ...storedConnection,
        firstSeenAt,
        lastSeenAt,
        guideIssuedAt,
        revokedAt: viewNumber(storedConnection.revokedAt),
      }
    : undefined
  const connectionStatus = businessConnectionStatus({
    connection,
    domainVerified: Boolean(verifiedRecord),
  })

  const displayName = viewText(intake?.displayName)
  const description = viewText(intake?.description)
  const targetCustomers = viewText(intake?.targetCustomers)
  const additionalContext = viewText(intake?.additionalContext)
  const objectiveIds = Array.isArray(intake?.objectives)
    ? (intake.objectives as unknown[]).filter((id): id is string => typeof id === "string")
    : []
  const websiteUrl = viewText(intake?.website?.url)
  const websiteStatus = viewStageStatus(intake?.website?.status, "skipped")
  const websitePagesCrawled = viewNumber(intake?.website?.pagesCrawled)
  const websiteFromCache =
    typeof intake?.website?.fromCache === "boolean" ? intake.website.fromCache : undefined
  const websiteError = stageError(intake?.website)
  const claimHostname = viewText(intake?.claim?.hostname)
  const claimState =
    intake?.claim?.state === "yours" || intake?.claim?.state === "held_by_other"
      ? intake.claim.state
      : "unclaimed"
  const domainHostname = viewText(intake?.domain?.hostname)
  const assessmentStatus = viewStageStatus(intake?.assessment?.status, "pending")
  const assessmentGeneratedAt = viewNumber(intake?.assessment?.generatedAt)
  const assessmentAttemptedAt = viewNumber(intake?.assessment?.attemptedAt)
  const assessmentEngine = completeEngineRef(intake?.assessment?.engine)
  const assessmentError = stageError(intake?.assessment)
  const assessmentResult = completeAssessmentResult(intake?.assessment?.result)
  const runState = intakeRunState(intake?.run, {
    website: intake?.website?.status,
    assessment: intake?.assessment?.status,
  })

  return {
    startingPoint,
    run: runState,
    ...(displayName ? { displayName } : {}),
    ...(description ? { description } : {}),
    ...(targetCustomers ? { targetCustomers } : {}),
    ...(additionalContext ? { additionalContext } : {}),
    objectives: objectiveIds.map((id) => ({
      id,
      label: objectiveLabel(id as BusinessObjectiveId),
    })),
    overall: intakeProgress(intake).status,
    website: {
      submitted: Boolean(websiteUrl),
      analyzed: websiteStatus === "completed",
      ...(websiteUrl ? { url: websiteUrl } : {}),
      ...(websitePagesCrawled !== undefined ? { pagesCrawled: websitePagesCrawled } : {}),
      ...(websiteFromCache !== undefined ? { fromCache: websiteFromCache } : {}),
      status: websiteStatus,
      ...(websiteError ? { error: websiteError } : {}),
    },
    connection: {
      status: connectionStatus,
      label: CONNECTION_STATUS_LABEL[connectionStatus],
      ...(firstSeenAt !== undefined ? { firstSeenAt } : {}),
      ...(lastSeenAt !== undefined ? { lastSeenAt } : {}),
      ...(guideIssuedAt !== undefined ? { guideIssuedAt } : {}),
    },
    claim: {
      ...(claimHostname
        ? { hostname: claimHostname }
        : verifiedRecord?.hostname
          ? { hostname: verifiedRecord.hostname }
          : views[0]?.hostname
            ? { hostname: views[0].hostname }
            : {}),
      // A record of our own is proof of ownership; a persisted refusal is the
      // only other state worth showing, and it never names the other account.
      state: views.length > 0 ? "yours" : claimState,
    },
    domain: {
      ...(domainHostname
        ? { hostname: domainHostname }
        : verifiedRecord?.hostname
          ? { hostname: verifiedRecord.hostname }
          : {}),
      records: views,
      verified: Boolean(verifiedRecord),
    },
    assessment: {
      status: assessmentStatus,
      ...(assessmentGeneratedAt !== undefined ? { generatedAt: assessmentGeneratedAt } : {}),
      ...(assessmentAttemptedAt !== undefined ? { attemptedAt: assessmentAttemptedAt } : {}),
      ...(assessmentEngine ? { engine: assessmentEngine } : {}),
      ...(assessmentError ? { error: assessmentError } : {}),
      ...(assessmentResult ? { result: assessmentResult } : {}),
    },
  }
}
