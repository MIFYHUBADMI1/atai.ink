import "server-only"

import {
  builderConnectionsCol,
  builderDispatchJobsCol,
  implementationTaskEventsCol,
  implementationTasksCol,
} from "@/lib/db/collections"
import { findUserById } from "@/lib/auth/users"
import { AppError } from "@/lib/errors"
import { logger } from "@/lib/logging/logger"
import { requireBusinessAccess } from "@/lib/business/access"
import type { Actor } from "@/lib/business/permissions"
import { cryptoId } from "@/lib/store/id"
import { getRepo, listUserRepos } from "@/lib/integrations/github/client"
import { consumeCredits, reverseCredits } from "@/lib/billing/credit-service"
import { authorizeSpecialistTeam, entitlementDenial } from "@/lib/billing/entitlements/require"
import { getBuilderCosts } from "@/lib/billing/runtime-config"
import {
  BUILDER_PROVIDERS,
  type BuilderConnectionDoc,
  type BuilderDispatchJobDoc,
  type BuilderProvider,
  type ImplementationTaskDoc,
  type ImplementationTaskStatus,
} from "@/lib/types/builder"
import { resolveBusinessAnchorProject } from "../anchor"
import { capabilitiesFor, providerSupports } from "./capabilities"
import {
  BuilderProviderError,
  dispatchToBuilder,
  fetchBuilderTaskStatus,
  sendCursorFollowUp,
  validateCursorKey,
  type DispatchResult,
  type ProviderStatusResult,
} from "./providers"
import { buildImplementationPrompt, implementationPromptInput, type ImplementationPrompt } from "./prompt"
import { decryptBuilderSecret, encryptBuilderSecret } from "./secrets"
import { readRepositoryContext, repositoryContextText } from "./repository-context"
import { lovableCallbackUrl, lovableDispatch, lovableFollowUp, lovableOAuthScopes, lovableStatus } from "./lovable"

/**
 * Builder connections and implementation tasks.
 *
 * Atai owns the analysis, the plan and the orchestration. A provider owns the
 * code. Every operation authorises business membership before it reads or
 * writes anything, and every task keeps the exact prompt it dispatched.
 */

export interface BuilderConnectionView {
  id: string
  provider: BuilderProvider
  status: BuilderConnectionDoc["status"]
  connectionType: BuilderConnectionDoc["connectionType"]
  capabilities: BuilderConnectionDoc["capabilities"]
  accountLabel?: string
  repoOwner?: string
  repoName?: string
  branch?: string
  projectUrl?: string
  lovableProjectId?: string
  lovableProjectName?: string
  autopilot: boolean
  isDefault: boolean
  hasCredential: boolean
  connectedBy: string
  connectedAt: number
  lastValidatedAt?: number
  lastSyncedAt?: number
  lastDispatchAt?: number
  lastError?: string | null
}

export interface BuilderPriorityView {
  index: number
  title: string
  priority: "immediate" | "short_term" | "later"
  explanation: string
}

export interface ImplementationTaskView {
  id: string
  connectionId: string
  provider: BuilderProvider
  title: string
  businessObjective: string
  expectedImpact: string
  priority: "immediate" | "short_term" | "later"
  status: ImplementationTaskStatus
  approvalStatus: ImplementationTaskDoc["approvalStatus"]
  dispatchKind?: ImplementationTaskDoc["dispatchKind"]
  implementationPrompt: string
  externalTaskUrl?: string
  externalPullRequestUrl?: string
  externalBranch?: string
  failureReason?: string
  createdAt: number
  updatedAt: number
}

export interface BuilderDashboard {
  connections: BuilderConnectionView[]
  priorities: BuilderPriorityView[]
  prompt: ImplementationPrompt | null
  promptUnavailableReason?: string
  tasks: ImplementationTaskView[]
  githubConnected: boolean
  githubUsername?: string
  costs: { promptCost: number; taskCost: number }
  lovableOAuth: {
    callbackUrl: string
    scopes: string[]
  }
  providers: Array<{
    id: BuilderProvider
    capabilities: BuilderConnectionDoc["capabilities"]
  }>
}

/**
 * The GitHub account this business can use. The acting member's own token wins;
 * otherwise fall back to the owner of a connected GitHub-backed builder, so a
 * teammate does not see "connect GitHub" for an account the business already has.
 */
async function githubAccountForBusiness(businessId: string, actorId: string) {
  const actor = await findUserById(actorId)
  if (actor?.githubAccessToken) return actor
  const connections = await (await builderConnectionsCol())
    .find({
      businessId,
      status: { $ne: "disconnected" },
      $or: [{ connectionType: "github_oauth" }, { provider: "github" }],
    })
    .sort({ createdAt: 1 })
    .toArray()
  for (const connection of connections) {
    const owner = await findUserById(connection.githubOwnerId ?? connection.connectedBy)
    if (owner?.githubAccessToken) return owner
  }
  return null
}

function viewOf(doc: BuilderConnectionDoc): BuilderConnectionView {
  return {
    id: doc.id,
    provider: doc.provider,
    status: doc.status,
    connectionType: doc.connectionType,
    capabilities: doc.capabilities,
    ...(doc.accountLabel ? { accountLabel: doc.accountLabel } : {}),
    ...(doc.repoOwner ? { repoOwner: doc.repoOwner } : {}),
    ...(doc.repoName ? { repoName: doc.repoName } : {}),
    ...(doc.branch ? { branch: doc.branch } : {}),
    ...(doc.projectUrl ? { projectUrl: doc.projectUrl } : {}),
    ...(doc.lovableProjectId ? { lovableProjectId: doc.lovableProjectId } : {}),
    ...(doc.lovableProjectName ? { lovableProjectName: doc.lovableProjectName } : {}),
    autopilot: Boolean(doc.autopilot),
    isDefault: Boolean(doc.isDefault),
    hasCredential: Boolean(doc.cursorApiKey || doc.lovableAccessToken),
    connectedBy: doc.connectedBy,
    connectedAt: doc.createdAt,
    ...(doc.lastValidatedAt ? { lastValidatedAt: doc.lastValidatedAt } : {}),
    ...(doc.lastSyncedAt ? { lastSyncedAt: doc.lastSyncedAt } : {}),
    ...(doc.lastDispatchAt ? { lastDispatchAt: doc.lastDispatchAt } : {}),
    ...(doc.lastError ? { lastError: doc.lastError } : {}),
  }
}

function taskView(doc: ImplementationTaskDoc): ImplementationTaskView {
  return {
    id: doc.id,
    connectionId: doc.connectionId,
    provider: doc.provider,
    title: doc.title,
    businessObjective: doc.businessObjective,
    expectedImpact: doc.expectedImpact,
    priority: doc.priority,
    status: doc.status,
    approvalStatus: doc.approvalStatus,
    ...(doc.dispatchKind ? { dispatchKind: doc.dispatchKind } : {}),
    implementationPrompt: doc.implementationPrompt,
    ...(doc.externalTaskUrl ? { externalTaskUrl: doc.externalTaskUrl } : {}),
    ...(doc.externalPullRequestUrl ? { externalPullRequestUrl: doc.externalPullRequestUrl } : {}),
    ...(doc.externalBranch ? { externalBranch: doc.externalBranch } : {}),
    ...(doc.failureReason ? { failureReason: doc.failureReason } : {}),
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  }
}

function promptFor(
  project: Awaited<ReturnType<typeof resolveBusinessAnchorProject>>["project"],
  businessName: string,
  priorityIndex?: number,
  repositoryContext?: string,
) {
  const input = implementationPromptInput({ project, businessName, priorityIndex, ...(repositoryContext ? { repositoryContext } : {}) })
  if (!input) {
    return {
      prompt: null,
      reason: "Finish your co-founder's first read first. Atai only dispatches work it has actually assessed.",
    } as const
  }
  try {
    return { prompt: buildImplementationPrompt(input) } as const
  } catch (error) {
    return {
      prompt: null,
      reason: error instanceof Error ? error.message : "There is no priority to dispatch yet.",
    } as const
  }
}

export async function builderDashboard(input: {
  businessId: string
  actor: Actor
  priorityIndex?: number
  includeRepositoryContext?: boolean
}): Promise<BuilderDashboard> {
  const access = await requireBusinessAccess({
    businessId: input.businessId,
    actor: input.actor,
    permission: "business.read",
  })
  const { project, ownerId } = await resolveBusinessAnchorProject({
    businessId: input.businessId,
    actor: input.actor,
    permission: "business.read",
  })
  // Coding agents are a specialist-team capability (Starter+).
  const denied = entitlementDenial(await authorizeSpecialistTeam(ownerId))
  if (denied) throw new AppError("PLAN_LIMIT", denied.message, 402)
  const githubAccount = input.actor.kind === "user"
    ? await githubAccountForBusiness(input.businessId, input.actor.id)
    : null
  const connections = await (await builderConnectionsCol())
    .find({ businessId: input.businessId, status: { $ne: "disconnected" } })
    .sort({ createdAt: 1 })
    .toArray()
  const tasks = await (await implementationTasksCol())
    .find({ businessId: input.businessId })
    .sort({ createdAt: -1 })
    .limit(30)
    .toArray()

  let repositoryContext: string | undefined
  if (input.includeRepositoryContext) {
    const connection = connections.find((item) => item.repoOwner && item.repoName)
    if (connection) {
      const owner = await findUserById(connection.githubOwnerId ?? connection.connectedBy)
      repositoryContext = repositoryContextText(
        await readRepositoryContext({
          token: owner?.githubAccessToken,
          owner: connection.repoOwner,
          repo: connection.repoName,
          branch: connection.branch,
        }),
      )
    }
  }
  const result = promptFor(project, access.business.name, input.priorityIndex, repositoryContext)
  const assessment = project.intake?.assessment?.result
  const priorities: BuilderPriorityView[] = (assessment?.priorities ?? []).map((priority, index) => ({
    index,
    title: priority.title ?? "Untitled priority",
    priority: priority.priority ?? "short_term",
    explanation: priority.explanation ?? "",
  }))

  const costs = await getBuilderCosts()
  return {
    connections: connections.map(viewOf),
    priorities,
    prompt: result.prompt,
    ...(result.prompt === null ? { promptUnavailableReason: result.reason } : {}),
    tasks: tasks.map(taskView),
    githubConnected: Boolean(githubAccount?.githubAccessToken),
    ...(githubAccount?.githubUsername ? { githubUsername: githubAccount.githubUsername } : {}),
    costs,
    lovableOAuth: {
      callbackUrl: lovableCallbackUrl(),
      scopes: lovableOAuthScopes(),
    },
    providers: BUILDER_PROVIDERS.map((id) => ({ id, capabilities: capabilitiesFor(id) })),
  }
}

export interface ConnectBuilderInput {
  businessId: string
  actor: Actor
  provider: BuilderProvider
  repoOwner?: string
  repoName?: string
  branch?: string
  apiKey?: string
  projectUrl?: string
}

function clean(value: string | undefined, max: number): string | undefined {
  const trimmed = value?.trim()
  return trimmed ? trimmed.slice(0, max) : undefined
}

function requireRepo(input: ConnectBuilderInput): { repoOwner: string; repoName: string } {
  const repoOwner = clean(input.repoOwner, 100)
  const repoName = clean(input.repoName, 100)
  if (!repoOwner || !repoName) {
    throw new BuilderProviderError("BUILDER_REPO_MISSING", "Choose the GitHub repository this builder should work in.", 400)
  }
  return { repoOwner, repoName }
}

export async function connectBuilder(input: ConnectBuilderInput): Promise<BuilderConnectionView> {
  await requireBusinessAccess({
    businessId: input.businessId,
    actor: input.actor,
    permission: "integrations.manage",
  })
  if (input.actor.kind !== "user") throw new AppError("BUSINESS_FORBIDDEN")

  const { ownerId } = await resolveBusinessAnchorProject({
    businessId: input.businessId,
    actor: input.actor,
    permission: "integrations.manage",
  })
  const denied = entitlementDenial(await authorizeSpecialistTeam(ownerId))
  if (denied) throw new AppError("PLAN_LIMIT", denied.message, 402)

  const now = Date.now()
  const githubAccount = await githubAccountForBusiness(input.businessId, input.actor.id)
  const set: Record<string, unknown> = {
    status: "connected",
    connectedBy: input.actor.id,
    capabilities: capabilitiesFor(input.provider),
    updatedAt: now,
    lastError: null,
    lastValidatedAt: now,
  }
  const unset: Record<string, 1> = {}

  if (input.provider === "lovable") {
    throw new BuilderProviderError(
      "BUILDER_NOT_CONFIGURED",
      "Connect Lovable through its MCP server so Atai can send work and read status.",
      400,
    )
  } else if (input.provider === "cursor") {
    const { repoOwner, repoName } = requireRepo(input)
    const apiKey = clean(input.apiKey, 500)
    if (!apiKey) {
      throw new BuilderProviderError("BUILDER_AUTH_MISSING", "Paste a Cursor Cloud Agents API key.", 400)
    }
    await validateCursorKey(apiKey)
    set.connectionType = "api_key"
    set.accountLabel = "Cursor Cloud Agents"
    set.repoOwner = repoOwner
    set.repoName = repoName
    const branch = clean(input.branch, 100)
    if (branch) set.branch = branch
    else unset.branch = 1
    set.cursorApiKey = encryptBuilderSecret(apiKey)
    unset.projectUrl = 1
    unset.githubOwnerId = 1
  } else {
    const { repoOwner, repoName } = requireRepo(input)
    if (!githubAccount?.githubAccessToken) {
      throw new BuilderProviderError(
        "BUILDER_AUTH_MISSING",
        "Connect GitHub to this account before adding a repository.",
        403,
      )
    }
    const repo = await getRepo(githubAccount.githubAccessToken, repoOwner, repoName).catch(() => null)
    if (!repo) {
      throw new BuilderProviderError("BUILDER_REPO_MISSING", "Atai could not open that repository. Check the name and your GitHub access.", 400)
    }
    set.connectionType = "github_oauth"
    set.githubOwnerId = githubAccount.id
    set.accountLabel = `@${githubAccount.githubUsername ?? repo.owner.login}`
    set.repoOwner = repoOwner
    set.repoName = repoName
    set.branch = clean(input.branch, 100) || repo.default_branch
    unset.projectUrl = 1
    unset.cursorApiKey = 1
  }

  const col = await builderConnectionsCol()
  const existing = await col.findOne({ businessId: input.businessId, provider: input.provider })
  if (existing) {
    await col.updateOne({ id: existing.id }, { $set: set, ...(Object.keys(unset).length ? { $unset: unset } : {}) })
    const updated = await col.findOne({ id: existing.id })
    if (!updated) throw new AppError("NOT_FOUND")
    return viewOf(updated)
  }

  const doc: BuilderConnectionDoc = {
    id: `bld_${cryptoId()}`,
    businessId: input.businessId,
    provider: input.provider,
    status: "connected",
    connectionType: set.connectionType as BuilderConnectionDoc["connectionType"],
    capabilities: capabilitiesFor(input.provider),
    connectedBy: input.actor.id,
    createdAt: now,
    updatedAt: now,
    lastValidatedAt: now,
    ...(typeof set.accountLabel === "string" ? { accountLabel: set.accountLabel } : {}),
    ...(typeof set.repoOwner === "string" ? { repoOwner: set.repoOwner } : {}),
    ...(typeof set.repoName === "string" ? { repoName: set.repoName } : {}),
    ...(typeof set.branch === "string" ? { branch: set.branch } : {}),
    ...(typeof set.projectUrl === "string" ? { projectUrl: set.projectUrl } : {}),
    ...(typeof set.cursorApiKey === "string" ? { cursorApiKey: set.cursorApiKey } : {}),
    ...(typeof set.githubOwnerId === "string" ? { githubOwnerId: set.githubOwnerId } : {}),
  }
  await col.insertOne(doc)
  return viewOf(doc)
}

export async function disconnectBuilder(input: {
  businessId: string
  connectionId: string
  actor: Actor
}): Promise<void> {
  await requireBusinessAccess({
    businessId: input.businessId,
    actor: input.actor,
    permission: "integrations.manage",
  })
  const col = await builderConnectionsCol()
  const result = await col.deleteOne({ id: input.connectionId, businessId: input.businessId })
  if (result.deletedCount === 0) throw new AppError("NOT_FOUND")
}

async function chargeBuilderCredits(input: {
  userId: string
  projectId: string
  amount: number
  idempotencyKey: string
  reason: string
}): Promise<{ subscriptionConsumed: number; permanentConsumed: number }> {
  if (input.amount <= 0) return { subscriptionConsumed: 0, permanentConsumed: 0 }
  const result = await consumeCredits({
    userId: input.userId,
    amount: input.amount,
    transactionType: "builder_task",
    idempotencyKey: input.idempotencyKey,
    referenceType: "project",
    referenceId: input.projectId,
    projectId: input.projectId,
    metadata: { reason: input.reason },
  })
  if (!result.success) {
    throw new AppError(
      "INSUFFICIENT_CREDITS",
      `You need ${input.amount} credits for this builder action. Top up or ask an admin to set the cost to 0.`,
      402,
    )
  }
  return {
    subscriptionConsumed: result.subscriptionConsumed,
    permanentConsumed: result.permanentConsumed,
  }
}

async function refundBuilderCredits(input: {
  userId: string
  projectId: string
  charge: { subscriptionConsumed: number; permanentConsumed: number }
  idempotencyKey: string
  reason: string
}): Promise<void> {
  for (const [creditType, amount] of [
    ["subscription", input.charge.subscriptionConsumed],
    ["permanent", input.charge.permanentConsumed],
  ] as const) {
    if (amount <= 0) continue
    await reverseCredits({
      userId: input.userId,
      creditType,
      amount,
      transactionType: "builder_task",
      idempotencyKey: `${input.idempotencyKey}_${creditType}`,
      referenceType: "project",
      referenceId: input.projectId,
      projectId: input.projectId,
      metadata: { reason: input.reason },
    }).catch((error) => {
      logger.warn("connected-business.builder.refund", "builder credit refund failed", {
        userId: input.userId,
        creditType,
        amount,
        message: error instanceof Error ? error.message : String(error),
      })
    })
  }
}

export async function listBuilderRepositories(input: {
  businessId: string
  actor: Actor
}): Promise<Array<{ fullName: string; owner: string; name: string; defaultBranch: string; private: boolean }>> {
  await requireBusinessAccess({
    businessId: input.businessId,
    actor: input.actor,
    permission: "integrations.manage",
  })
  if (input.actor.kind !== "user") throw new AppError("BUSINESS_FORBIDDEN")
  const githubAccount = await githubAccountForBusiness(input.businessId, input.actor.id)
  if (!githubAccount?.githubAccessToken) {
    throw new BuilderProviderError("BUILDER_AUTH_MISSING", "Connect GitHub to this account first.", 403)
  }
  const repos = await listUserRepos(githubAccount.githubAccessToken, 1)
  return repos
    .sort((a, b) => Number(b.permissions?.push ?? false) - Number(a.permissions?.push ?? false) || a.full_name.localeCompare(b.full_name))
    .map((repo) => ({
      fullName: repo.full_name,
      owner: repo.owner.login,
      name: repo.name,
      defaultBranch: repo.default_branch,
      private: repo.private,
    }))
}

export async function updateBuilderSettings(input: {
  businessId: string
  connectionId: string
  actor: Actor
  autopilot?: boolean
  isDefault?: boolean
}): Promise<BuilderConnectionView> {
  await requireBusinessAccess({
    businessId: input.businessId,
    actor: input.actor,
    permission: "integrations.manage",
  })
  const col = await builderConnectionsCol()
  const connection = await col.findOne({ id: input.connectionId, businessId: input.businessId })
  if (!connection) throw new AppError("NOT_FOUND")
  if (input.isDefault) {
    await col.updateMany({ businessId: input.businessId, id: { $ne: input.connectionId } }, { $set: { isDefault: false } })
  }
  const updated = await col.findOneAndUpdate(
    { id: input.connectionId, businessId: input.businessId },
    {
      $set: {
        ...(input.autopilot !== undefined ? { autopilot: input.autopilot } : {}),
        ...(input.isDefault !== undefined ? { isDefault: input.isDefault } : {}),
        updatedAt: Date.now(),
      },
    },
    { returnDocument: "after" },
  )
  if (!updated) throw new AppError("NOT_FOUND")
  return viewOf(updated)
}

async function recordTaskEvent(input: {
  task: ImplementationTaskDoc
  actorId: string
  eventType: string
  previousStatus?: ImplementationTaskStatus
  newStatus: ImplementationTaskStatus
  metadata?: Record<string, unknown>
}) {
  await (await implementationTaskEventsCol()).insertOne({
    id: `ite_${cryptoId()}`,
    taskId: input.task.id,
    businessId: input.task.businessId,
    eventType: input.eventType,
    ...(input.previousStatus ? { previousStatus: input.previousStatus } : {}),
    newStatus: input.newStatus,
    ...(input.metadata ? { metadata: input.metadata } : {}),
    actorId: input.actorId,
    createdAt: Date.now(),
  })
}

export async function createImplementationTask(input: {
  businessId: string
  connectionId: string
  actor: Actor
  priorityIndex?: number
}): Promise<ImplementationTaskView> {
  await requireBusinessAccess({
    businessId: input.businessId,
    actor: input.actor,
    permission: "integrations.manage",
  })
  if (input.actor.kind !== "user") throw new AppError("BUSINESS_FORBIDDEN")
  const { project, ownerId } = await resolveBusinessAnchorProject({
    businessId: input.businessId,
    actor: input.actor,
    permission: "integrations.manage",
  })
  const denied = entitlementDenial(await authorizeSpecialistTeam(ownerId))
  if (denied) throw new AppError("PLAN_LIMIT", denied.message, 402)
  const connection = await (await builderConnectionsCol()).findOne({
    id: input.connectionId,
    businessId: input.businessId,
    status: "connected",
  })
  if (!connection) throw new AppError("NOT_FOUND", "Connect a builder before creating a task.")
  if (connection.provider === "lovable" && !connection.lovableProjectId) {
    throw new BuilderProviderError("BUILDER_REPO_MISSING", "Choose the Lovable project Atai may send work to.", 400)
  }
  const business = await requireBusinessAccess({
    businessId: input.businessId,
    actor: input.actor,
    permission: "business.read",
  })
  const owner = await findUserById(connection.githubOwnerId ?? connection.connectedBy)
  const repositoryContext = repositoryContextText(
    await readRepositoryContext({
      token: owner?.githubAccessToken,
      owner: connection.repoOwner,
      repo: connection.repoName,
      branch: connection.branch,
    }),
  )
  const result = promptFor(project, business.business.name, input.priorityIndex, repositoryContext)
  if (!result.prompt) throw new BuilderProviderError("BUILDER_DISPATCH_FAILED", result.reason, 409)
  const assessment = project.intake?.assessment?.result
  const priority = assessment?.priorities[input.priorityIndex ?? 0]
  const now = Date.now()
  const taskId = `itask_${cryptoId()}`
  const costs = await getBuilderCosts()
  const promptCharge = await chargeBuilderCredits({
    userId: input.actor.id,
    projectId: project.id,
    amount: costs.promptCost,
    idempotencyKey: `builder_prompt_${taskId}`,
    reason: "Implementation prompt generation",
  })
  const task: ImplementationTaskDoc = {
    id: taskId,
    userId: input.actor.id,
    businessId: input.businessId,
    connectionId: connection.id,
    provider: connection.provider,
    title: result.prompt.title,
    description: priority?.explanation ?? result.prompt.priorityTitle,
    businessObjective: priority?.whyItMatters ?? "Improve the business from Atai's first read.",
    implementationPlan: result.prompt.body,
    implementationPrompt: result.prompt.body,
    expectedImpact: priority?.expectedOutcome ?? "A measurable improvement in the area Atai prioritised.",
    priority: result.prompt.priorityHorizon,
    status: "awaiting_review",
    approvalStatus: "pending",
    createdAt: now,
    updatedAt: now,
  }
  try {
    await (await implementationTasksCol()).insertOne(task)
  } catch (error) {
    await refundBuilderCredits({
      userId: input.actor.id,
      projectId: project.id,
      charge: promptCharge,
      idempotencyKey: `builder_prompt_refund_${taskId}`,
      reason: "Implementation prompt generation failed",
    })
    throw error
  }
  await recordTaskEvent({ task, actorId: input.actor.id, eventType: "created", newStatus: "awaiting_review" }).catch((error) => {
    logger.error("builders.create", "task created without its first event", { taskId, error })
  })
  return taskView(task)
}

async function taskFor(input: { businessId: string; taskId: string; actor: Actor }): Promise<ImplementationTaskDoc> {
  await requireBusinessAccess({
    businessId: input.businessId,
    actor: input.actor,
    permission: "integrations.manage",
  })
  const task = await (await implementationTasksCol()).findOne({ id: input.taskId, businessId: input.businessId })
  if (!task) throw new AppError("NOT_FOUND")
  return task
}

export async function approveImplementationTask(input: {
  businessId: string
  taskId: string
  actor: Actor
}): Promise<ImplementationTaskView> {
  if (input.actor.kind !== "user") throw new AppError("BUSINESS_FORBIDDEN")
  const task = await taskFor(input)
  if (task.status !== "awaiting_review" && task.status !== "draft") {
    throw new AppError("VALIDATION", "This task is not waiting for approval.", 409)
  }
  const now = Date.now()
  const updated = await (await implementationTasksCol()).findOneAndUpdate(
    { id: task.id, status: task.status },
    { $set: { status: "approved", approvalStatus: "approved", approvedBy: input.actor.id, approvedAt: now, updatedAt: now } },
    { returnDocument: "after" },
  )
  if (!updated) throw new AppError("VALIDATION", "This task changed while you were approving it. Reload and try again.", 409)
  await recordTaskEvent({ task: updated, actorId: input.actor.id, eventType: "approved", previousStatus: task.status, newStatus: "approved" }).catch((error) => {
    logger.error("builders.approve", "task approved without its event", { taskId: task.id, error })
  })
  const connection = await (await builderConnectionsCol()).findOne({ id: task.connectionId, businessId: input.businessId })
  if (connection?.autopilot) {
    return enqueueImplementationDispatch(input)
  }
  return taskView(updated)
}

async function dispatchClaimedTask(task: ImplementationTaskDoc, actorId: string): Promise<ImplementationTaskView> {
  const col = await implementationTasksCol()
  const connection = await (await builderConnectionsCol()).findOne({ id: task.connectionId, businessId: task.businessId })
  if (!connection || connection.status !== "connected") {
    throw new AppError("NOT_FOUND", "This builder connection is no longer available.")
  }

  if (connection.provider === "lovable" && !connection.lovableProjectId) {
    throw new BuilderProviderError("BUILDER_REPO_MISSING", "Choose the Lovable project Atai may send work to.", 400)
  }
  const owner = await findUserById(connection.githubOwnerId ?? connection.connectedBy)
  const githubToken = owner?.githubAccessToken ?? undefined
  const credential = connection.cursorApiKey ? decryptBuilderSecret(connection.cursorApiKey) : undefined
  const now = Date.now()
  try {
    const sent: DispatchResult =
      connection.provider === "lovable" && connection.lovableProjectId
        ? await lovableDispatch({ connection, prompt: task.implementationPrompt }).then((result) => ({
            kind: "direct" as const,
            ...(result.externalMessageId ? { externalMessageId: result.externalMessageId } : {}),
            ...(result.externalThreadId ? { externalThreadId: result.externalThreadId } : {}),
            ...(result.externalTaskUrl ? { externalUrl: result.externalTaskUrl } : {}),
            state: result.state,
          }))
        : await dispatchToBuilder(connection.provider, {
            prompt: task.implementationPrompt,
            title: task.title,
            ...(connection.repoOwner ? { repoOwner: connection.repoOwner } : {}),
            ...(connection.repoName ? { repoName: connection.repoName } : {}),
            ...(connection.branch ? { branch: connection.branch } : {}),
            ...(connection.projectUrl ? { projectUrl: connection.projectUrl } : {}),
            ...(githubToken ? { githubToken } : {}),
            ...(credential ? { credential } : {}),
            idempotencyKey: task.id,
          })
    const directWorking = sent.kind === "direct" && sent.state && /run|work|progress|queue|creating|active/i.test(sent.state)
    const nextStatus: ImplementationTaskStatus = directWorking ? "agent_working" : "dispatched"
    const update: Record<string, unknown> = {
      status: nextStatus,
      dispatchKind: sent.kind,
      updatedAt: now,
    }
    if (sent.externalId) update.externalAgentId = sent.externalId
    if (sent.externalRunId) update.externalRunId = sent.externalRunId
    if (sent.externalMessageId) update.externalMessageId = sent.externalMessageId
    if (sent.externalThreadId) update.externalThreadId = sent.externalThreadId
    if (sent.externalUrl) update.externalTaskUrl = sent.externalUrl
    const updated = await col.findOneAndUpdate({ id: task.id }, { $set: update }, { returnDocument: "after" })
    if (!updated) throw new AppError("NOT_FOUND")
    await (await builderConnectionsCol()).updateOne(
      { id: connection.id },
      { $set: { lastDispatchAt: now, lastSyncedAt: now, lastError: null, updatedAt: now } },
    )
    await recordTaskEvent({
      task: updated,
      actorId,
      eventType: sent.kind === "direct" ? "dispatched_direct" : "handed_off",
      previousStatus: "dispatching",
      newStatus: nextStatus,
      metadata: { kind: sent.kind, externalId: sent.externalId ?? null },
    })
    return taskView(updated)
  } catch (error) {
    const message = (error instanceof Error ? error.message : String(error)).replace(/\s+/g, " ").slice(0, 300)
    await (await builderConnectionsCol()).updateOne(
      { id: connection.id },
      { $set: { lastError: message, updatedAt: now } },
    ).catch(() => undefined)
    logger.warn("connected-business.builder.dispatch", "builder dispatch failed", {
      businessId: task.businessId,
      provider: connection.provider,
      message,
    })
    throw error
  }
}

/** Worker entry point. It assumes the task is already claimed as dispatching. */
export async function performImplementationDispatch(input: {
  taskId: string
  actorId: string
}): Promise<ImplementationTaskView> {
  const task = await (await implementationTasksCol()).findOne({ id: input.taskId })
  if (!task) throw new AppError("NOT_FOUND")
  if (["dispatched", "agent_working", "awaiting_input", "awaiting_change_review", "completed", "cancelled"].includes(task.status)) {
    return taskView(task)
  }
  return dispatchClaimedTask(task, input.actorId)
}

/** Queue an approved task. The browser request ends here; a worker does the provider call. */
export async function enqueueImplementationDispatch(input: {
  businessId: string
  taskId: string
  actor: Actor
}): Promise<ImplementationTaskView> {
  if (input.actor.kind !== "user") throw new AppError("BUSINESS_FORBIDDEN")
  const task = await taskFor(input)
  if (["dispatched", "agent_working", "awaiting_input", "awaiting_change_review", "completed"].includes(task.status)) {
    return taskView(task)
  }
  if (task.status === "dispatching") return taskView(task)
  if (task.status !== "approved") {
    throw new AppError("VALIDATION", "Approve this task before dispatching it.", 409)
  }
  const connection = await (await builderConnectionsCol()).findOne({ id: task.connectionId, businessId: input.businessId })
  if (!connection || connection.status !== "connected") {
    throw new AppError("NOT_FOUND", "This builder connection is no longer available.")
  }
  if (connection.provider === "lovable" && !connection.lovableProjectId) {
    throw new BuilderProviderError("BUILDER_REPO_MISSING", "Choose the Lovable project Atai may send work to.", 400)
  }
  const { project } = await resolveBusinessAnchorProject({
    businessId: input.businessId,
    actor: input.actor,
    permission: "integrations.manage",
  })
  const now = Date.now()
  const jobId = `bjob_${cryptoId()}`
  const costs = await getBuilderCosts()
  const taskCharge = await chargeBuilderCredits({
    userId: input.actor.id,
    projectId: project.id,
    amount: costs.taskCost,
    idempotencyKey: `builder_task_${jobId}`,
    reason: "Implementation task dispatch",
  })
  const claimed = await (await implementationTasksCol()).findOneAndUpdate(
    { id: task.id, status: "approved" },
    { $set: { status: "dispatching", updatedAt: now } },
    { returnDocument: "after" },
  )
  if (!claimed) {
    await refundBuilderCredits({
      userId: input.actor.id,
      projectId: project.id,
      charge: taskCharge,
      idempotencyKey: `builder_task_refund_${jobId}`,
      reason: "Implementation task was already claimed by another request",
    })
    const current = await (await implementationTasksCol()).findOne({ id: task.id, businessId: input.businessId })
    if (current) return taskView(current)
    throw new AppError("NOT_FOUND")
  }
  const job: BuilderDispatchJobDoc = {
    id: jobId,
    businessId: input.businessId,
    projectId: project.id,
    taskId: task.id,
    connectionId: connection.id,
    chargedUserId: input.actor.id,
    status: "queued",
    charge: taskCharge,
    attempts: 0,
    maxAttempts: 2,
    nextAttemptAt: now,
    createdAt: now,
    updatedAt: now,
  }
  try {
    await recordTaskEvent({
      task: claimed,
      actorId: input.actor.id,
      eventType: "dispatch_queued",
      previousStatus: "approved",
      newStatus: "dispatching",
    })
    await (await builderDispatchJobsCol()).insertOne(job)
  } catch (error) {
    await (await implementationTasksCol()).updateOne(
      { id: task.id, status: "dispatching" },
      { $set: { status: "approved", updatedAt: Date.now() } },
    )
    await refundBuilderCredits({
      userId: input.actor.id,
      projectId: project.id,
      charge: taskCharge,
      idempotencyKey: `builder_task_refund_${jobId}`,
      reason: "Implementation task could not be queued",
    })
    throw error
  }
  return taskView(claimed)
}

/** Claim queued jobs oldest-first and run the provider call. Safe to call from cron or after(). */
export async function processBuilderDispatchJobs(input: { jobId?: string; limit?: number } = {}): Promise<{
  processed: number
  completed: number
  failed: number
}> {
  const col = await builderDispatchJobsCol()
  const now = Date.now()
  await col.updateMany(
    { status: "running", leaseUntil: { $lt: now } },
    { $set: { status: "queued", nextAttemptAt: now, updatedAt: now } },
  )
  let processed = 0
  let completed = 0
  let failed = 0
  const limit = Math.min(25, Math.max(1, input.limit ?? 10))
  for (let index = 0; index < limit; index += 1) {
    const filter: Record<string, unknown> = input.jobId
      ? { id: input.jobId, status: "queued" }
      : { status: "queued", nextAttemptAt: { $lte: now } }
    const job = await col.findOneAndUpdate(
      filter,
      { $set: { status: "running", leaseUntil: now + 120_000, updatedAt: now }, $inc: { attempts: 1 } },
      { sort: { createdAt: 1 }, returnDocument: "after" },
    )
    if (!job) break
    processed += 1
    try {
      await performImplementationDispatch({ taskId: job.taskId, actorId: "system:builder-worker" })
      await col.updateOne(
        { id: job.id },
        { $set: { status: "completed", updatedAt: Date.now() }, $unset: { leaseUntil: "" } },
      )
      completed += 1
    } catch (error) {
      const message = (error instanceof Error ? error.message : String(error)).replace(/\s+/g, " ").slice(0, 300)
      if (job.attempts >= job.maxAttempts) {
        await col.updateOne(
          { id: job.id },
          { $set: { status: "failed", lastError: message, updatedAt: Date.now() }, $unset: { leaseUntil: "" } },
        )
        const task = await (await implementationTasksCol()).findOne({ id: job.taskId })
        const stillUnsent = task && !["completed", "cancelled", "dispatched", "agent_working", "awaiting_input", "awaiting_change_review"].includes(task.status)
        if (task && stillUnsent) {
          await refundBuilderCredits({
            userId: job.chargedUserId ?? task.userId,
            projectId: job.projectId,
            charge: job.charge ?? { subscriptionConsumed: 0, permanentConsumed: 0 },
            idempotencyKey: `builder_task_refund_${job.id}`,
            reason: "Implementation task dispatch failed",
          })
        }
        if (task && stillUnsent) {
          const failedTask = await (await implementationTasksCol()).findOneAndUpdate(
            { id: task.id },
            { $set: { status: "failed", failureReason: message, updatedAt: Date.now() } },
            { returnDocument: "after" },
          )
          if (failedTask) {
            await recordTaskEvent({
              task: failedTask,
              actorId: "system:builder-worker",
              eventType: "dispatch_failed",
              previousStatus: task.status,
              newStatus: "failed",
              metadata: { message },
            })
          }
        }
        failed += 1
      } else {
        await col.updateOne(
          { id: job.id },
          {
            $set: { status: "queued", lastError: message, nextAttemptAt: Date.now() + 30_000, updatedAt: Date.now() },
            $unset: { leaseUntil: "" },
          },
        )
      }
    }
  }
  return { processed, completed, failed }
}

/** Backwards-compatible synchronous path used by the lifecycle tests. */
export async function dispatchImplementationTask(input: {
  businessId: string
  taskId: string
  actor: Actor
}): Promise<ImplementationTaskView> {
  return enqueueImplementationDispatch(input)
}

const CURSOR_STATUS_MAP: Array<[RegExp, ImplementationTaskStatus]> = [
  [/fail|error|cancel|expired/i, "failed"],
  [/done|complete|finish|success/i, "awaiting_change_review"],
  [/run|work|progress|queue|pending|creating|active/i, "agent_working"],
]

const LOVABLE_STATUS_MAP: Array<[RegExp, ImplementationTaskStatus]> = [
  [/fail|error|cancel/i, "failed"],
  [/awaiting_input|awaiting_approval|paused|pause/i, "awaiting_input"],
  [/complete|done|finish|success|stopped/i, "awaiting_change_review"],
  [/run|work|progress|queue|pending|start/i, "agent_working"],
]

/** Refresh a task from the provider. Cursor is the only provider with a status API. */
async function refreshTaskStatus(task: ImplementationTaskDoc, actorId: string): Promise<ImplementationTaskView> {
  if (!providerSupports(task.provider, "execution_status")) return taskView(task)
  const connection = await (await builderConnectionsCol()).findOne({ id: task.connectionId, businessId: task.businessId })
  if (!connection) return taskView(task)
  const status: ProviderStatusResult | null =
    task.provider === "lovable"
      ? await lovableStatus({
          connection,
          ...(task.externalMessageId ? { messageId: task.externalMessageId } : {}),
          ...(task.externalThreadId ? { threadId: task.externalThreadId } : {}),
        })
      : task.externalAgentId && connection.cursorApiKey
        ? await fetchBuilderTaskStatus(task.provider, {
            credential: decryptBuilderSecret(connection.cursorApiKey),
            externalAgentId: task.externalAgentId,
            ...(task.externalRunId ? { externalRunId: task.externalRunId } : {}),
          })
        : null
  if (!status) return taskView(task)
  const statusMap = task.provider === "lovable" ? LOVABLE_STATUS_MAP : CURSOR_STATUS_MAP
  const nextStatus = statusMap.find(([pattern]) => pattern.test(status.state))?.[1] ?? task.status
  const update: Record<string, unknown> = { updatedAt: Date.now() }
  if (nextStatus !== task.status) update.status = nextStatus
  if (status.externalRunId) update.externalRunId = status.externalRunId
  if (status.pullRequestUrl) update.externalPullRequestUrl = status.pullRequestUrl
  if (status.branch) update.externalBranch = status.branch
  if (status.result) update.executionResult = status.result
  if (status.failure) update.failureReason = status.failure
  if (nextStatus === "awaiting_change_review") update.completedAt = Date.now()
  const updated = await (await implementationTasksCol()).findOneAndUpdate({ id: task.id }, { $set: update }, { returnDocument: "after" })
  if (!updated) throw new AppError("NOT_FOUND")
  if (nextStatus !== task.status) {
    await recordTaskEvent({
      task: updated,
      actorId,
      eventType: "status_refreshed",
      previousStatus: task.status,
      newStatus: nextStatus,
    })
  }
  return taskView(updated)
}

export async function refreshImplementationTask(input: {
  businessId: string
  taskId: string
  actor: Actor
}): Promise<ImplementationTaskView> {
  const task = await taskFor(input)
  return refreshTaskStatus(task, input.actor.id)
}

/** Cron: refresh active direct-execution tasks without a member request. */
export async function processBuilderStatusSync(input: { limit?: number } = {}): Promise<{ checked: number }> {
  const tasks = await (await implementationTasksCol())
    .find({
      provider: { $in: ["cursor", "lovable"] },
      status: { $in: ["dispatched", "agent_working", "awaiting_input", "awaiting_change_review"] },
    })
    .sort({ updatedAt: 1 })
    .limit(Math.min(50, Math.max(1, input.limit ?? 20)))
    .toArray()
  let checked = 0
  for (const task of tasks) {
    try {
      await refreshTaskStatus(task, "system:builder-status")
      checked += 1
    } catch (error) {
      logger.warn("connected-business.builder.status-sync", "status sync failed", {
        taskId: task.id,
        message: error instanceof Error ? error.message : String(error),
      })
    }
  }
  return { checked }
}

export async function completeImplementationTask(input: {
  businessId: string
  taskId: string
  actor: Actor
}): Promise<ImplementationTaskView> {
  const task = await taskFor(input)
  if (!["awaiting_change_review", "dispatched"].includes(task.status) || (task.status === "dispatched" && task.dispatchKind === "direct")) {
    throw new AppError("VALIDATION", "This task is not waiting for a change review.", 409)
  }
  const now = Date.now()
  const updated = await (await implementationTasksCol()).findOneAndUpdate(
    { id: task.id, status: task.status },
    { $set: { status: "completed", completedAt: now, updatedAt: now } },
    { returnDocument: "after" },
  )
  if (!updated) throw new AppError("VALIDATION", "This task changed while you were completing it. Reload and try again.", 409)
  await recordTaskEvent({ task: updated, actorId: input.actor.id, eventType: "completed", previousStatus: task.status, newStatus: "completed" }).catch((error) => {
    logger.error("builders.complete", "task completed without its event", { taskId: task.id, error })
  })
  return taskView(updated)
}

export async function cancelImplementationTask(input: {
  businessId: string
  taskId: string
  actor: Actor
}): Promise<ImplementationTaskView> {
  const task = await taskFor(input)
  if (["completed", "cancelled", "failed"].includes(task.status)) {
    throw new AppError("VALIDATION", "This task is already finished.", 409)
  }
  const updated = await (await implementationTasksCol()).findOneAndUpdate(
    { id: task.id },
    { $set: { status: "cancelled", updatedAt: Date.now() } },
    { returnDocument: "after" },
  )
  if (!updated) throw new AppError("NOT_FOUND")
  await recordTaskEvent({ task: updated, actorId: input.actor.id, eventType: "cancelled", previousStatus: task.status, newStatus: "cancelled" }).catch((error) => {
    logger.error("builders.cancel", "task cancelled without its event", { taskId: task.id, error })
  })
  return taskView(updated)
}

export async function followUpImplementationTask(input: {
  businessId: string
  taskId: string
  actor: Actor
  prompt: string
}): Promise<ImplementationTaskView> {
  const task = await taskFor(input)
  if (!providerSupports(task.provider, "follow_up")) {
    throw new AppError("VALIDATION", "This builder does not support follow-up runs from Atai.", 400)
  }
  const connection = await (await builderConnectionsCol()).findOne({ id: task.connectionId, businessId: input.businessId })
  if (!connection) throw new AppError("NOT_FOUND", "This builder connection is no longer available.")
  const prompt = input.prompt.trim().slice(0, 8_000)
  const run: { externalRunId?: string; externalMessageId?: string; externalThreadId?: string } | null =
    task.provider === "lovable"
      ? await lovableFollowUp({ connection, prompt })
      : task.externalAgentId && connection.cursorApiKey
        ? await sendCursorFollowUp({
            credential: decryptBuilderSecret(connection.cursorApiKey),
            externalAgentId: task.externalAgentId,
            prompt,
          })
        : null
  if (!run) throw new AppError("VALIDATION", "This builder has no active task to follow up.", 400)
  const updated = await (await implementationTasksCol()).findOneAndUpdate(
    { id: task.id },
    {
      $set: {
        status: "agent_working",
        ...(run.externalRunId ? { externalRunId: run.externalRunId } : {}),
        ...(run.externalMessageId ? { externalMessageId: run.externalMessageId } : {}),
        ...(run.externalThreadId ? { externalThreadId: run.externalThreadId } : {}),
        updatedAt: Date.now(),
      },
    },
    { returnDocument: "after" },
  )
  if (!updated) throw new AppError("NOT_FOUND")
  await recordTaskEvent({ task: updated, actorId: input.actor.id, eventType: "follow_up", previousStatus: task.status, newStatus: "agent_working" }).catch((error) => {
    logger.error("builders.followUp", "follow-up sent without its event", { taskId: task.id, error })
  })
  return taskView(updated)
}

export interface ImplementationTaskEventView {
  id: string
  eventType: string
  previousStatus?: ImplementationTaskStatus
  newStatus: ImplementationTaskStatus
  metadata?: Record<string, unknown>
  actorId: string
  createdAt: number
}

export async function implementationTaskEvents(input: {
  businessId: string
  taskId: string
  actor: Actor
}): Promise<ImplementationTaskEventView[]> {
  await requireBusinessAccess({
    businessId: input.businessId,
    actor: input.actor,
    permission: "business.read",
  })
  const task = await (await implementationTasksCol()).findOne({ id: input.taskId, businessId: input.businessId })
  if (!task) throw new AppError("NOT_FOUND")
  const rows = await (await implementationTaskEventsCol())
    .find({ taskId: task.id, businessId: input.businessId })
    .sort({ createdAt: 1 })
    .toArray()
  return rows.map((row) => ({
    id: row.id,
    eventType: row.eventType,
    ...(row.previousStatus ? { previousStatus: row.previousStatus } : {}),
    newStatus: row.newStatus,
    ...(row.metadata ? { metadata: row.metadata } : {}),
    actorId: row.actorId,
    createdAt: row.createdAt,
  }))
}

/** A failed dispatch may be prepared for another explicit dispatch. */
export async function retryImplementationTask(input: {
  businessId: string
  taskId: string
  actor: Actor
}): Promise<ImplementationTaskView> {
  const task = await taskFor(input)
  if (task.status !== "failed") {
    throw new AppError("VALIDATION", "Only a failed task can be retried.", 409)
  }
  const updated = await (await implementationTasksCol()).findOneAndUpdate(
    { id: task.id, status: "failed" },
    { $set: { status: "approved", approvalStatus: "approved", updatedAt: Date.now() }, $unset: { failureReason: "" } },
    { returnDocument: "after" },
  )
  if (!updated) throw new AppError("VALIDATION", "This task changed while you were retrying it.", 409)
  await recordTaskEvent({ task: updated, actorId: input.actor.id, eventType: "retry_prepared", previousStatus: "failed", newStatus: "approved" }).catch((error) => {
    logger.error("builders.retry", "retry prepared without its event", { taskId: task.id, error })
  })
  return taskView(updated)
}
