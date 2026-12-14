import type { ProjectUnderstanding } from "./understanding"
import type { ApplicationSpecification } from "./specification"
import type { PlanAnalysis } from "./plan-analysis"
import type { AIArtifact } from "./ai-artifacts"
import type { RuntimeProvisioningMap } from "@/lib/runtime/provisioning/types"
import type { BusinessConnection, BusinessIntake, BusinessStartingPoint } from "./business-intake"
import type { PlanningEngineRef, PlanningFailure } from "./planning-engine"
import type { LedgerTransactionType } from "@/lib/billing/config"

/** Explicit Atai project lifecycle (spec section 30). State is always
 * persisted server-side and never inferred from frontend state alone. */
export type ProjectState =
  | "created"
  | "analyzing"
  | "analysis_complete"
  | "analysis_failed"
  | "specification_ready"
  | "plan_ready"
  | "plan_failed"
  | "awaiting_build_confirmation"
  | "building"
  | "build_complete"
  | "build_failed"
  | "ready"
  | "deploying"
  | "deployed"
  | "deployment_failed"
  | "pending_plan"

/**
 * States where the built application exists (or is being produced): the plan is
 * a read-only archive because editing it here can no longer reach the built
 * app — changes go through the follow-up edit flow. build_failed is
 * deliberately excluded: a retry re-sends the whole plan
 * (retryProjectStep → startProjectBuild), so the plan must stay editable until
 * the build succeeds.
 */
export const PLAN_LOCKED_STATES: ReadonlySet<ProjectState> = new Set([
  "building",
  "deploying",
  "ready",
  "build_complete",
  "deployment_failed",
])

export function planIsLocked(state: ProjectState): boolean {
  return PLAN_LOCKED_STATES.has(state)
}

/** Character cap for one follow-up edit instruction to the builder — shared
 * by the REST route, the Edit workspace and the Co-founder tool so all three
 * enforce the same limit. */
export const FOLLOWUP_PROMPT_MAX = 12_000

/** Bookkeeping for an analysis/planning run — lets the workspace show how many
 * attempts have happened and detect a run that died without reporting. */
export interface ProjectPipelineRecovery {
  phase: "understand" | "plan"
  /** Attempts of the current run (first try = 1). */
  attempts: number
  lastAttemptAt: number
  lastError?: string
  /** Stall recoveries triggered for this run — capped server-side. */
  autoRestarts?: number
}

export type ProjectMode = "website" | "scratch" | "github"

/** How the website was analyzed: "relevant" (AI-interpreted) or "deep" (full-site research). */
export type CrawlMode = "relevant" | "deep"

/** User-selected pipeline quality mode: "legacy" (fast, single-stage) or "heavy" (7-stage enhanced pipeline). */
export type UserPipelineMode = "legacy" | "heavy"

export type BuildRunStatus = "reserved" | "running" | "succeeded" | "failed" | "stopped"

export interface BuildRun {
  id: string
  userId: string
  mirrorProjectId: string
  totalumProjectId?: string
  kind: "initial" | "followup"
  prompt: string
  status: BuildRunStatus
  startedAt: number
  completedAt?: number
  creditsReserved: number
  creditsConsumed?: number
  firecrawlUsage?: Record<string, unknown>
  totalumUsage?: Record<string, unknown>
  error?: string
  providerMetadata?: Record<string, unknown>
}

export type CreditTransactionType = "grant" | "reserve" | "consume" | "refund" | "deduction"

export interface CreditTransaction {
  id: string
  userId: string
  type: CreditTransactionType
  amount: number // positive = credited to user, negative = debited
  reason: string
  buildRunId?: string
  createdAt: number
  /** Ledger classification for this movement. Without it a consume is recorded
   * as `build_finalization`, which makes plan/scrape/crawl charges look like
   * builds in the credit history. */
  ledgerTransactionType?: LedgerTransactionType
  /** Optional metadata for webhook tracking, payment IDs, etc. */
  metadata?: Record<string, unknown>
}

export interface ProjectEvent {
  id: string
  at: number
  level: "info" | "warn" | "error"
  stage: string
  message: string
}

export interface ConversationMessage {
  id: string
  role: "user" | "assistant" | "system"
  content: string
  at: number
}

export interface DeploymentRecord {
  id: string
  status: "idle" | "building" | "deploying" | "success" | "failed"
  productionUrl?: string
  /** Active custom domain attached to this deployment, if any. */
  customDomain?: string
  /** Provider status for the custom domain (e.g. pending, active). */
  customDomainStatus?: string
  updatedAt: number
  error?: string
}

export interface DeploymentHistoryEntry {
  id: string
  startedAt: number
  completedAt?: number
  status: "deploying" | "success" | "failed"
  productionUrl?: string
  customDomain?: string
  creditsCharged?: number
  error?: string
}

/** The AI agent's post-build summary — critical info like credentials,
 * what's included, and next steps. Extracted from Totalum's
 * realtimeConversation "finished" messages when a build completes. */
export interface BuildSummary {
  /** The AI's summary message text (may contain markdown). */
  message: string
  /** When this summary was captured. */
  createdAt: number
  /** Version ID created by this build, if any. */
  versionId?: string
  /** Any secrets the agent says are needed. */
  secretKeysNeeded?: Record<string, { isProvided: boolean; description: string }>
}

export type InfrastructureSubscriptionStatus =
  | "active"
  | "pending"
  | "expired"
  | "cancelled"
  | "past_due"
  /** Historical record whose purchased terms or paid-through date cannot be established. */
  | "needs_review"

/**
 * Snapshot of the terms actually purchased for an infrastructure plan.
 * Future lifecycle decisions use this snapshot, never today's catalog.
 */
export interface InfrastructurePurchasedTerms {
  planId: string
  planName: string
  storageLimitBytes: number
  totalumInfrastructureCreditLimit: number
  /** Credits charged for this period (0 for the free Testing plan). */
  priceCredits: number
  purchasedAt: number
  /** Purchased period length in milliseconds. */
  durationMs: number
}

export interface InfrastructureLifecycleLock {
  token: string
  acquiredAt: number
}

export interface InfrastructureSubscription {
  /** Current infrastructure plan ID. */
  planId: string
  /** Display name of the current plan. */
  planName: string
  /** Storage limit in bytes. */
  storageLimitBytes: number
  /** Totalum infrastructure credit cap per month. */
  totalumInfrastructureCreditLimit: number
  /** Subscription status. */
  status: InfrastructureSubscriptionStatus
  /** When the subscription was started. */
  startedAt: number
  /** When the subscription expires. */
  expiresAt: number
  /** Whether to auto-renew (for paid plans). Infrastructure is fixed-duration;
   * this stays false unless a safe recurring-billing integration is added. */
  autoRenew: boolean
  /** Terms captured at purchase time. Absent on legacy records. */
  purchasedTerms?: InfrastructurePurchasedTerms
  /** Last successful manual renewal, if any. */
  renewedAt?: number
  /** Number of successful manual renewals in the current subscription. */
  renewalCount?: number
  /** When the paid period ended and the downgrade was recorded. */
  expiredAt?: number
  /** Set when the user cancelled future renewal; paid-through access remains. */
  cancelledAt?: number
  /** Historical record that must not be auto-expired until reviewed. */
  needsReview?: boolean
  reviewReason?: string
  /** Idempotency key of the last purchase/renewal applied to this record. */
  lastPurchaseKey?: string
  /** Recent applied purchase keys, kept across expiry/rebuild so an old retry
   * can never grant a fresh entitlement after a newer purchase. */
  appliedPurchaseKeys?: string[]
  /** Short-lived lock serializing purchase/renewal and expiration. */
  lifecycleLock?: InfrastructureLifecycleLock
  /** Last time usage was synced from Totalum. */
  lastUsageSyncAt?: number
  /** Totalum infrastructure credits used this period. */
  totalumCreditsUsed?: number
  /** Storage used in bytes (approximate). */
  storageUsedBytes?: number
  /** Whether the project is over its storage quota. */
  overQuota?: boolean
  /** Synchronization status with Totalum. */
  syncStatus?: "synced" | "pending" | "failed"
}

export type StackType = "fullstack" | "backend" | "frontend" | "unknown"
export type AuthProviderChoice = "google" | "github" | "both" | "none" | "unknown"
export type DatabaseChoice = "builtin" | "custom"

export interface ProjectPreferences {
  /** User-chosen app name/brand. */
  appName?: string
  /** Stack type preference. */
  stackType?: StackType
  /** Database choice: built-in (Totalum) or custom provider. */
  databaseChoice?: DatabaseChoice
  /** Custom DB provider name (if databaseChoice === 'custom'). */
  customDbProvider?: string
  /** Custom DB provider detail (if databaseChoice === 'custom'). */
  customDbProviderDetail?: string
  /** Auth provider preference. */
  authProviders?: AuthProviderChoice
  /** Any additional notes from the user. */
  additionalNotes?: string
}

export interface MirrorProject {
  id: string
  userId: string
  /** Workspace the project belongs to (ADR-7). Absent for legacy/personal projects. */
  workspaceId?: string
  mode: ProjectMode
  /** Whether the founder arrived with a business already running. Absent on
   * every project created before this feature and must read as "from_scratch". */
  startingPoint?: BusinessStartingPoint
  /** What the founder told us about an existing business, what we could read,
   * and the assessment built from it. Only present for existing businesses. */
  intake?: BusinessIntake
  /** Proof that the customer's own application is connected to Atai. Only
   * present for existing businesses; absent means nothing has been issued. */
  connection?: BusinessConnection
  /** The connected business that owns this project (ADR-8). Present on an
   * *anchor* project: a hidden row that carries credits and runtime keys for a
   * business whose workspace lives at `/business/<id>`. Written only by
   * `ensureBusinessForProject`. Absent means this is an ordinary build project. */
  businessId?: string
  name: string
  state: ProjectState
  sourceUrl?: string
  crawlMode?: CrawlMode
  pipelineMode?: UserPipelineMode
  idea?: string
  understanding?: ProjectUnderstanding
  specification?: ApplicationSpecification
  requestedProjectId?: string
  totalumProjectId?: string
  developmentUrl?: string
  events: ProjectEvent[]
  conversation: ConversationMessage[]
  deployment: DeploymentRecord
  deploymentHistory: DeploymentHistoryEntry[]
  createdAt: number
  updatedAt: number
  error?: string
  specSanitized?: boolean
  /** AI's post-build summary with important instructions for the user. */
  buildSummary?: BuildSummary
  /** Infrastructure subscription for this project. */
  infrastructure?: InfrastructureSubscription
  /** User preferences collected during project creation. */
  preferences?: ProjectPreferences
  /** Cached AI co-founder plan analysis (Collaborate workspace). */
  planAnalysis?: PlanAnalysis
  /** Accepted plan-change decisions, fed back into the AI context. */
  planUpdateNotes?: string[]
  /** Set once the legacy `conversation` history has been imported into the
   * project-scoped chat threads, so deleting that thread cannot resurrect it. */
  collabChatHistoryImportedAt?: number
  /** GitHub mode: README content from the repository */
  githubReadme?: string
  /** GitHub mode: structured file tree string */
  githubFileTree?: string
  /** GitHub mode (extend): zip download URL for the source code */
  githubZipUrl?: string
  /** GitHub mode (extend): bounded text snapshot of the existing codebase,
   * read with the user's token so private repositories are included too. */
  githubSnapshot?: string
  /** Primary language reported by GitHub, so the builder knows when the code is reference rather than a same-stack continuation. */
  githubLanguage?: string
  /** Project visibility: private (default) or public. Can only be public if deployed. */
  visibility?: "private" | "public"
  /** Phase 8: per-environment runtime credential provisioning metadata.
   * SAFE METADATA ONLY (status/keyId/prefix/timestamps) — never a plaintext
   * secret or key hash; api_keys remains the credential source of truth. */
  runtimeProvisioning?: RuntimeProvisioningMap
  /** Analysis/planning run bookkeeping (attempts, last activity, stall recovery). */
  pipelineRecovery?: ProjectPipelineRecovery
  /** The /settings/ai engine that planned this project. */
  planningEngine?: PlanningEngineRef
  /** Base plan price before the engine multiplier, so the switch panel can
   * quote the next attempt accurately. */
  planningBaseCost?: number
  /** The last planning attempt failed because of the engine. Collaborate uses
   * this to name the engine, explain the failure and offer a switch. */
  planningFailure?: PlanningFailure
  /** Every AI stage output produced for this project — including raw model
   * text when an answer could not be parsed. Surfaced on Collaborate. */
  aiArtifacts?: AIArtifact[]
  /** Timestamp of the last status poll for builds in "building" or "deploying" state.
   * Used to distinguish stale builds (lastPolledAt > 5 minutes ago) from actively polled builds.
   * Optional - no migration needed, will populate on next poll for active builds. */
  lastPolledAt?: number
  /** Set when a background pipeline run (auto-build, website analysis, deep
   * crawl) stopped because the owner could not afford the next step. There is
   * no HTTP request to refuse in that flow, so the shortfall is recorded here
   * and the credit gate turns it into the same top-up overlay. */
  creditBlock?: ProjectCreditBlock
  /** Founder opt-in for the co-founder to read this project's product
   * analytics (events the built app reports via atai.analytics). Absent or
   * enabled:false means OFF — insights are never read without consent. */
  analyticsConsent?: ProjectAnalyticsConsent
}

/** Per-project founder permission for co-founder analytics insights. */
export interface ProjectAnalyticsConsent {
  enabled: boolean
  updatedAt: number
}

/** A credit shortfall raised by a run with no request to answer. Safe numbers
 * only — never a balance other than the owner's own. */
export interface ProjectCreditBlock {
  required: number
  available: number
  /** What the founder was trying to get done, e.g. "the website analysis". */
  action: string
  at: number
  resume?: "build" | "analysis"
}

/** Alias used throughout the frontend; kept distinct from `MirrorProject` so
 * call sites read naturally while the server-side type name stays explicit. */
export type Project = MirrorProject

/** Lightweight shape returned by the project list endpoint. */
export interface ProjectSummary {
  id: string
  name: string
  mode: ProjectMode
  state: ProjectState
  sourceUrl?: string
  updatedAt: number
  thumbnailUrl?: string | null
  /** Present so the projects list can resume a build that is still running
   * after the founder left the project page (see lib/projects/build-recovery). */
  totalumProjectId?: string
  lastPolledAt?: number
  visibility?: "private" | "public"
  /** Absent reads as "from_scratch". Lets the list label and gate a connected
   * business as a real business, never as an app built from scratch. */
  startingPoint?: BusinessStartingPoint
  /** Present on an anchor project, so the portfolio can hide it behind the
   * business row it belongs to. */
  businessId?: string
}

/** User-facing labels for lifecycle states. */
export const STATE_LABELS: Record<ProjectState, string> = {
  created: "Created",
  analyzing: "Analyzing website",
  analysis_complete: "Analysis complete",
  analysis_failed: "Understanding needs attention",
  specification_ready: "Application plan ready",
  plan_ready: "Plan ready — review before building",
  plan_failed: "Plan needs attention",
  awaiting_build_confirmation: "Awaiting build confirmation",
  building: "Building application",
  build_complete: "Build complete",
  build_failed: "Build failed",
  ready: "Ready",
  deploying: "Deploying",
  deployed: "Deployed",
  deployment_failed: "Deployment failed",
  pending_plan: "Pending plan",
}
