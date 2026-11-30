import type { ObjectId } from "mongodb"

/**
 * A builder is the coding tool that owns the founder's application.
 *
 * Atai owns the business understanding, planning and orchestration. The builder
 * owns implementation. Not every provider can receive a prompt directly, so
 * capabilities are explicit and the UI never turns a handoff into a claim of
 * remote execution.
 */
export const BUILDER_PROVIDERS = [
  "cursor",
  "github",
  "lovable",
  "replit",
  "bolt",
  "v0",
  "github_copilot",
  "windsurf",
] as const
export type BuilderProvider = (typeof BUILDER_PROVIDERS)[number]

export const PROVIDER_CAPABILITIES = [
  "direct_dispatch",
  "follow_up",
  "execution_status",
  "pull_request",
  "repository",
  "task_handoff",
  "issue_handoff",
  "prompt_link",
] as const
export type ProviderCapability = (typeof PROVIDER_CAPABILITIES)[number]

export const BUILDER_STATUSES = ["connected", "needs_attention", "disconnected"] as const
export type BuilderStatus = (typeof BUILDER_STATUSES)[number]

export const IMPLEMENTATION_TASK_STATUSES = [
  "draft",
  "awaiting_review",
  "approved",
  "dispatching",
  "dispatched",
  "agent_working",
  "awaiting_input",
  "awaiting_change_review",
  "completed",
  "failed",
  "cancelled",
] as const
export type ImplementationTaskStatus = (typeof IMPLEMENTATION_TASK_STATUSES)[number]

export type ImplementationDispatchKind = "direct" | "handoff" | "prompt_link"

export interface BuilderConnectionDoc {
  _id?: ObjectId
  id: string
  businessId: string
  provider: BuilderProvider
  status: BuilderStatus
  /** Human label only. Never a token. */
  accountLabel?: string
  connectionType: "api_key" | "github_oauth" | "mcp_oauth" | "handoff"
  capabilities: ProviderCapability[]
  /** Founder opt-in: an approved task is queued for dispatch automatically. */
  autopilot?: boolean
  /** The preferred target when several builders are connected. */
  isDefault?: boolean
  /** GitHub repository, also used as the Cursor source repository. */
  repoOwner?: string
  repoName?: string
  branch?: string
  /** Lovable project address, when the founder supplied one. */
  projectUrl?: string
  /** Lovable MCP project/workspace target, selected after OAuth. */
  lovableProjectId?: string
  lovableWorkspaceId?: string
  lovableProjectName?: string
  /** AES-256-GCM ciphertext. Never returned to a client. */
  cursorApiKey?: string
  lovableAccessToken?: string
  lovableRefreshToken?: string
  lovableTokenExpiresAt?: number
  lovableClientId?: string
  lovableClientSecret?: string
  /** The account that connected it. Credentials that belong to a person stay theirs. */
  connectedBy: string
  /** The account whose GitHub token validates the repository and opens issues.
   *  Usually the connector; set separately when a teammate uses the business
   *  GitHub account that another member connected. */
  githubOwnerId?: string
  createdAt: number
  updatedAt: number
  lastValidatedAt?: number
  lastSyncedAt?: number
  lastDispatchAt?: number
  lastError?: string | null
  disconnectedAt?: number
}

export interface ImplementationTaskDoc {
  _id?: ObjectId
  id: string
  userId: string
  businessId: string
  connectionId: string
  provider: BuilderProvider
  title: string
  description: string
  businessObjective: string
  implementationPlan: string
  implementationPrompt: string
  expectedImpact: string
  priority: "immediate" | "short_term" | "later"
  status: ImplementationTaskStatus
  approvalStatus: "pending" | "approved" | "rejected"
  approvedBy?: string
  approvedAt?: number
  /** How the prompt left Atai. A handoff is not execution. */
  dispatchKind?: ImplementationDispatchKind
  externalAgentId?: string
  externalRunId?: string
  externalMessageId?: string
  externalThreadId?: string
  externalTaskUrl?: string
  externalBranch?: string
  externalPullRequestUrl?: string
  executionResult?: string
  failureReason?: string
  createdAt: number
  updatedAt: number
  completedAt?: number
}

export interface ImplementationTaskEventDoc {
  _id?: ObjectId
  id: string
  taskId: string
  businessId: string
  eventType: string
  previousStatus?: ImplementationTaskStatus
  newStatus: ImplementationTaskStatus
  metadata?: Record<string, unknown>
  actorId: string
  createdAt: number
}

/** Durable dispatch outbox. A row is claimed before provider work starts. */
export interface BuilderDispatchJobDoc {
  _id?: ObjectId
  id: string
  businessId: string
  projectId: string
  taskId: string
  connectionId: string
  /** The member whose credits paid for this dispatch. */
  chargedUserId?: string
  status: "queued" | "running" | "completed" | "failed"
  charge?: { subscriptionConsumed: number; permanentConsumed: number }
  attempts: number
  maxAttempts: number
  nextAttemptAt: number
  leaseUntil?: number
  lastError?: string
  createdAt: number
  updatedAt: number
}

/** Short-lived OAuth state for a hosted Lovable MCP client. */
export interface BuilderOAuthStateDoc {
  _id?: ObjectId
  id: string
  businessId: string
  actorId: string
  provider: "lovable"
  state: string
  codeVerifier: string
  clientId: string
  clientSecret?: string
  redirectUri: string
  createdAt: number
  expiresAt: number
}
