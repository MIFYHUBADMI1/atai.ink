import "server-only"
import { store, cryptoId } from "@/lib/store/store"
import { checkRateLimit } from "@/lib/auth/rate-limit"
import { logger } from "@/lib/logging/logger"
import { reserveCredits, releaseReservation, getAvailableCredits } from "@/lib/billing/credit-service"
import { classifyComplexity, getTierCost } from "@/lib/credits/credits"
import { launchProject, runAgent, deployProject, getDeploymentStatus, getProject, isTotalumConfigured, isProjectIdAvailable } from "@/lib/integrations/totalum/service"
import type { LaunchProjectResponse } from "@/lib/integrations/totalum/types"
import { isLaunchTimeout, TotalumError } from "@/lib/integrations/totalum/errors"
import { totalumBuildProfileForUser } from "@/lib/integrations/totalum/build-profile-server"
import { holdTotalumPromptLease, releaseTotalumAdmissionForProject } from "@/lib/integrations/totalum/admission"
import { reconcileAmbiguousLaunch } from "@/lib/analysis/launch-reconcile"
import { validateProjectId } from "@/lib/projects/project-id"
import { initializeProjectInfrastructure } from "@/lib/infrastructure/service"
import { getInfrastructurePlan } from "@/lib/infrastructure/plans"
import { infrastructureDenial } from "@/lib/infrastructure/access"
import { buildFollowupAgentPrompt, buildInitialBuildPrompt } from "@/lib/analysis/prompt-builder"
import { githubBuildContext } from "@/lib/analysis/github-context"
import { getBuildCost } from "@/lib/billing/build-auth"
import { getDeploymentCosts } from "@/lib/billing/runtime-config"
import {
  authorizeProductionWork,
  releaseSubdomainSlot,
  reserveSubdomainSlot,
} from "@/lib/billing/entitlements/require"
import { getProjectAttachments, clearProjectAttachments } from "@/lib/projects/attachments"
import { CONNECTED_BUSINESS_BUILD_BLOCKED, isConnectedBusiness } from "@/lib/connected-business/guards"
import {
  getPlanSection,
  validatePlanSectionValue,
  applySectionUpdate,
  computePlanHealth,
  type PlanSectionId,
} from "@/lib/analysis/plan-sections"
import { decisionForProposal } from "@/lib/analysis/cofounder"
import { ApplicationSpecificationSchema } from "@/lib/types/specification"
import type { MirrorProject, BuildRun, ProjectEvent } from "@/lib/types/project"
import { FOLLOWUP_PROMPT_MAX } from "@/lib/types/project"
import type { PlanProposal } from "@/lib/types/plan-analysis"

/**
 * Shared project mutation services — the ONE implementation of build /
 * follow-up / deploy / plan-section-update, used by BOTH the REST routes and
 * the Co-founder tools (spec sections 1, 3, 86). The REST routes are being
 * rewired to delegate here; behavior is preserved exactly.
 */

function event(stage: string, message: string, level: ProjectEvent["level"] = "info"): ProjectEvent {
  return { id: cryptoId(), at: Date.now(), level, stage, message }
}

// ─── Build (initial) ─────────────────────────────────────────────────────────

export type PreparedProjectId =
  | { ok: true; requestedProjectId: string }
  | { ok: false; status: number; code: string; message: string }

export async function prepareRequestedProjectId(
  project: MirrorProject,
  input?: string,
): Promise<PreparedProjectId> {
  if (project.totalumProjectId) {
    return { ok: true, requestedProjectId: project.requestedProjectId ?? project.totalumProjectId }
  }

  const requestedProjectId = input?.trim() || project.requestedProjectId
  if (!requestedProjectId) {
    return {
      ok: false,
      status: 422,
      code: "PROJECT_ID_REQUIRED",
      message: "Choose your business address before starting the build.",
    }
  }

  const validationError = validateProjectId(requestedProjectId)
  if (validationError) {
    return { ok: false, status: 422, code: "VALIDATION", message: validationError }
  }

  const locallyAvailable = await store.isRequestedProjectIdAvailable(requestedProjectId, project.id)
  if (!locallyAvailable || !(await isProjectIdAvailable(requestedProjectId))) {
    return {
      ok: false,
      status: 409,
      code: "PROJECT_ID_UNAVAILABLE",
      message: "That business address is already in use. Choose another address.",
    }
  }

  const claimed = await store.claimRequestedProjectId(project.id, requestedProjectId)
  if (!claimed) {
    return {
      ok: false,
      status: 409,
      code: "PROJECT_ID_UNAVAILABLE",
      message: "That business address was just taken. Choose another address.",
    }
  }

  return { ok: true, requestedProjectId }
}

export interface StartBuildResult {
  ok: boolean
  status: number
  code: string
  message?: string
  buildRunId?: string
  totalumProjectId?: string
  tier?: string
  creditsCharged?: number
}

export async function startProjectBuild(userId: string, projectId: string): Promise<StartBuildResult> {
  // Rate-limit build initiation: 5 builds per hour per user (unchanged).
  await checkRateLimit({ action: "project_build", identifier: userId, limit: 5, windowMs: 60 * 60 * 1000 })

  const project = await store.getProject(projectId)
  if (!project || project.userId !== userId) {
    return { ok: false, status: 404, code: "UNAUTHORIZED_PROJECT_ACCESS", message: "We couldn't find this project." }
  }
  const infrastructureBlocked = infrastructureDenial(project.infrastructure)
  if (infrastructureBlocked) {
    return { ok: false, status: 402, code: infrastructureBlocked.code, message: infrastructureBlocked.message }
  }
  if (isConnectedBusiness(project)) {
    return { ok: false, status: 409, code: "NOT_A_BUILD_PROJECT", message: CONNECTED_BUSINESS_BUILD_BLOCKED }
  }
  if (project.state === "building" || project.state === "deploying") {
    return { ok: false, status: 409, code: "AGENT_RUNNING", message: "This project is already being built." }
  }
  const buildDenied = await authorizeProductionWork(userId, "buildProduction", {
    hasExistingProductionApp: Boolean(project.totalumProjectId),
  })
  if (buildDenied) {
    return {
      ok: false,
      status: 402,
      code: buildDenied.code ?? "PLAN_LIMIT",
      message: buildDenied.reason ?? "Your plan does not include production builds.",
    }
  }
  if (!project.specification) {
    return { ok: false, status: 409, code: "VALIDATION", message: "This project has no application plan yet." }
  }
  if (!isTotalumConfigured()) {
    return { ok: false, status: 503, code: "PROVIDER_NOT_CONFIGURED", message: "The build engine isn't connected yet. Add your Totalum API key to enable building." }
  }

  const preparedProjectId = await prepareRequestedProjectId(project)
  if (!preparedProjectId.ok) return preparedProjectId
  const requestedProjectId = preparedProjectId.requestedProjectId

  const tier = project.specification.complexity ?? classifyComplexity(project.specification)
  // Price an initial build through the same authority as the automatic pipeline
  // (lib/analysis/pipeline.ts) and POST /api/projects/[id]/build, so one project
  // cannot cost two different amounts depending on who started it. Follow-up
  // edits keep getBuildCost — they are a separate, flat-priced product (§6.7).
  const pipelineMode = project.pipelineMode ?? "legacy"
  const creditsNeeded = await getTierCost(tier, pipelineMode)
  const buildProfile = await totalumBuildProfileForUser(userId, "build")
  const run: BuildRun = {
    id: cryptoId(),
    userId,
    mirrorProjectId: projectId,
    kind: "initial",
    prompt: buildInitialBuildPrompt(project.specification, project.understanding, project.preferences, project.idea, githubBuildContext(project)),
    status: "reserved",
    startedAt: Date.now(),
    creditsReserved: creditsNeeded,
    providerMetadata: {
      totalumTier: buildProfile.tier,
      totalumEngineVersion: buildProfile.engineVersion,
      computePriority: buildProfile.computePriority,
    },
  }
  await store.createBuildRun(run)

  // Atomic build-slot claim — the real guard against duplicate concurrent builds.
  const claimed = await store.claimBuildSlot(projectId, { state: "building" })
  if (!claimed) {
    await store.updateBuildRun(run.id, { status: "failed", error: "build already in progress" })
    return { ok: false, status: 409, code: "AGENT_RUNNING", message: "This project is already being built." }
  }

  const available = await getAvailableCredits(userId)
  if (available < creditsNeeded) {
    await store.updateBuildRun(run.id, { status: "failed", error: "insufficient credits" })
    await store.updateProject(projectId, { state: project.state })
    return { ok: false, status: 402, code: "INSUFFICIENT_CREDITS", message: `You don't have enough credits for this build. Required: ${creditsNeeded.toLocaleString()}, Available: ${available.toLocaleString()}.` }
  }

  const reserved = await reserveCredits({ userId, amount: creditsNeeded, buildId: run.id, reason: `${tier.charAt(0).toUpperCase() + tier.slice(1)} application build`, projectId })
  if (!reserved) {
    await store.updateBuildRun(run.id, { status: "failed", error: "insufficient credits" })
    await store.updateProject(projectId, { state: project.state })
    return { ok: false, status: 402, code: "INSUFFICIENT_CREDITS", message: "You don't have enough credits for this build." }
  }

  const previousState = project.state
  try {
    // A previous launch created the provider project but its first prompt did
    // not start. Reuse that project: launching again would create a suffixed
    // duplicate and leave the founder's address permanently taken.
    if (project.totalumProjectId) {
      const existing = await getProject(project.totalumProjectId)
      if (existing.agentProcessStatus === "idle") {
        try {
          await runAgent(project.totalumProjectId, run.prompt, {
            userId,
            priority: buildProfile.computePriority,
            tier: buildProfile.tier,
          })
        } catch (error) {
          if (!(error instanceof TotalumError && error.code === "AGENT_RUNNING")) throw error
        }
        await store.updateBuildRun(run.id, { status: "running", totalumProjectId: project.totalumProjectId })
        await store.updateProject(projectId, { state: "building", totalumProjectId: project.totalumProjectId })
        if (!project.infrastructure) {
          await initializeProjectInfrastructure(projectId, project.totalumProjectId).catch((e) => {
            logger.error("api.projects.build", "infrastructure init failed", { projectId, error: (e as Error).message })
          })
        }
        await store.appendEvent(projectId, event("build", "Resumed the build and sent your plan to the AI agent."))
        return { ok: true, status: 200, code: "OK", buildRunId: run.id, totalumProjectId: project.totalumProjectId, tier, creditsCharged: creditsNeeded }
      }
      await releaseReservation({ userId, amount: creditsNeeded, buildId: run.id, reason: "Build provider already has a run", projectId })
      await store.updateBuildRun(run.id, { status: "failed", error: "provider project already has a build" })
      return {
        ok: false,
        status: 409,
        code: "AGENT_RUNNING",
        message: "This project is already being built in the build engine. Please wait for it to finish.",
      }
    }

    const defaultPlan = getInfrastructurePlan(project.infrastructure?.planId ?? "testing")
    const infraCap = defaultPlan?.totalumInfrastructureCredits ?? 5

    // Composer attachments staged at creation ride the first build prompt
    // (launch `files`). Kept on failure so the retry re-sends them.
    const attachments = await getProjectAttachments(projectId).catch(() => [])
    const launchFiles = attachments.map((a) => ({ name: a.name, content: a.content }))

    let launch: LaunchProjectResponse
    try {
      launch = await launchProject(
        {
          projectId: requestedProjectId,
          prompt: run.prompt,
          tier: buildProfile.tier,
          ...(buildProfile.engineVersion === "v2" ? { engineVersion: "v2" as const } : {}),
          maxInfrastructureCreditsPerMonth: infraCap,
          ...(launchFiles.length ? { files: launchFiles } : {}),
        },
        { userId, priority: buildProfile.computePriority },
      )
    } catch (launchError) {
      const reconciled = await reconcileAmbiguousLaunch(requestedProjectId, launchError)
      if (!reconciled) {
        if (launchError instanceof TotalumError) await releaseTotalumAdmissionForProject(requestedProjectId)
        throw launchError
      }
      if (!isLaunchTimeout(launchError)) {
        await holdTotalumPromptLease({ userId, priority: buildProfile.computePriority, kind: "launch", projectId: reconciled.projectId })
      }
      launch = reconciled
    }
    if (launch.projectId !== requestedProjectId) {
      throw new TotalumError("PROJECT_ID_UNAVAILABLE")
    }
    await store.updateBuildRun(run.id, { status: "running", totalumProjectId: launch.projectId })
    await store.updateProject(projectId, { state: "building", totalumProjectId: launch.projectId })

    if (!project.infrastructure) {
      await initializeProjectInfrastructure(projectId, launch.projectId).catch((e) => {
        logger.error("api.projects.build", "infrastructure init failed", { projectId, error: (e as Error).message })
      })
    }

    await store.appendEvent(projectId, event("build", "Build started"))
    if (launchFiles.length) {
      await clearProjectAttachments(projectId).catch((e) => {
        logger.warn("api.projects.build", "attachment cleanup failed", { projectId, error: (e as Error).message })
      })
      await store.appendEvent(projectId, event("build", `Shared ${launchFiles.length} attached file${launchFiles.length === 1 ? "" : "s"} with the builder.`))
    }
    return { ok: true, status: 200, code: "OK", buildRunId: run.id, totalumProjectId: launch.projectId, tier, creditsCharged: creditsNeeded }
  } catch (providerError) {
    // The provider project exists; only its first prompt did not start. Keep
    // the build active so the status poll can send the stored prompt to the
    // idle agent instead of refunding a project that already exists.
    if (providerError instanceof TotalumError && providerError.code === "AGENT_NOT_STARTED" && providerError.projectId) {
      await store.updateBuildRun(run.id, { status: "running", totalumProjectId: providerError.projectId })
      await store.updateProject(projectId, { state: "building", totalumProjectId: providerError.projectId })
      await store.appendEvent(projectId, event("build", "Your project is ready — sending the plan to the builder now.", "warn"))
      return { ok: true, status: 200, code: "OK", buildRunId: run.id, totalumProjectId: providerError.projectId, tier, creditsCharged: creditsNeeded }
    }
    await releaseReservation({ userId, amount: creditsNeeded, buildId: run.id, reason: "Build provider failure", projectId })
    await store.updateBuildRun(run.id, { status: "failed", error: (providerError as Error).message })
    await store.updateProject(projectId, { state: previousState })
    await store.appendEvent(projectId, event("build", "Build could not be started. Credits were refunded.", "error"))
    throw providerError
  }
}

// ─── Follow-up edit ──────────────────────────────────────────────────────────

export interface SendFollowupResult {
  ok: boolean
  status: number
  code: string
  message?: string
  buildRunId?: string
  tier?: string
  creditsCharged?: number
  /** Present on INSUFFICIENT_CREDITS so REST can keep its structured 402 body. */
  required?: number
  available?: number
}

export async function sendProjectFollowup(userId: string, projectId: string, prompt: string): Promise<SendFollowupResult> {
  await checkRateLimit({ action: "project_agent", identifier: userId, limit: 20, windowMs: 60 * 60 * 1000 })

  const project = await store.getProject(projectId)
  if (!project || project.userId !== userId) {
    return { ok: false, status: 404, code: "UNAUTHORIZED_PROJECT_ACCESS", message: "We couldn't find this project." }
  }
  const infrastructureBlocked = infrastructureDenial(project.infrastructure)
  if (infrastructureBlocked) {
    return { ok: false, status: 402, code: infrastructureBlocked.code, message: infrastructureBlocked.message }
  }
  if (!project.totalumProjectId) {
    return { ok: false, status: 409, code: "VALIDATION", message: "This project hasn't been built yet." }
  }
  if (project.state === "building" || project.state === "deploying") {
    return { ok: false, status: 409, code: "AGENT_RUNNING", message: "Please wait for the current change to finish." }
  }
  // Follow-up edits are production work: the builder, its database changes and
  // the specialist team are the same paid capability as an initial build.
  const planDenied = await authorizeProductionWork(userId, "buildProduction", {
    hasExistingProductionApp: true,
  })
  if (planDenied) {
    return {
      ok: false,
      status: 402,
      code: planDenied.code ?? "PLAN_LIMIT",
      message: planDenied.reason ?? "Your plan does not include production changes.",
    }
  }

  const trimmed = prompt.trim()
  if (trimmed.length < 2) {
    return { ok: false, status: 422, code: "VALIDATION", message: "Please describe the change you want." }
  }
  if (trimmed.length > FOLLOWUP_PROMPT_MAX) {
    return {
      ok: false,
      status: 422,
      code: "VALIDATION",
      message: "Edit instructions are limited to 12,000 characters — split large changes into separate instructions.",
    }
  }
  if (!isTotalumConfigured()) {
    return { ok: false, status: 503, code: "PROVIDER_NOT_CONFIGURED", message: "The build engine isn't connected yet." }
  }

  const userMsg = { id: cryptoId(), role: "user" as const, content: trimmed, at: Date.now() }
  await store.appendMessage(projectId, userMsg)

  const tier = project.specification?.complexity ?? classifyComplexity(project.specification!)
  const creditsNeeded = await getBuildCost(tier)
  const buildProfile = await totalumBuildProfileForUser(userId, "edit")

  const run: BuildRun = {
    id: cryptoId(),
    userId,
    mirrorProjectId: projectId,
    totalumProjectId: project.totalumProjectId,
    kind: "followup",
    prompt: trimmed,
    status: "reserved",
    startedAt: Date.now(),
    creditsReserved: creditsNeeded,
    providerMetadata: {
      totalumTier: buildProfile.tier,
      totalumEngineVersion: buildProfile.engineVersion,
      computePriority: buildProfile.computePriority,
    },
  }
  await store.createBuildRun(run)

  const claimed = await store.claimBuildSlot(projectId, { state: "building" })
  if (!claimed) {
    await store.updateBuildRun(run.id, { status: "failed", error: "build already in progress" })
    return { ok: false, status: 409, code: "AGENT_RUNNING", message: "Please wait for the current change to finish." }
  }

  const available = await getAvailableCredits(userId)
  if (available < creditsNeeded) {
    await store.updateBuildRun(run.id, { status: "failed", error: "insufficient credits" })
    await store.updateProject(projectId, { state: project.state })
    return { ok: false, status: 402, code: "INSUFFICIENT_CREDITS", required: creditsNeeded, available, message: `You need ${creditsNeeded.toLocaleString()} credits for this edit (${tier} tier). Available: ${available.toLocaleString()}.` }
  }

  const reserved = await reserveCredits({
    userId,
    amount: creditsNeeded,
    buildId: run.id,
    reason: `${tier.charAt(0).toUpperCase() + tier.slice(1)} application follow-up`,
    projectId,
  })
  if (!reserved) {
    await store.updateBuildRun(run.id, { status: "failed", error: "insufficient credits" })
    await store.updateProject(projectId, { state: project.state })
    return { ok: false, status: 402, code: "INSUFFICIENT_CREDITS", required: creditsNeeded, available, message: `You need ${creditsNeeded.toLocaleString()} credits for this edit (${tier} tier). Please top up and try again.` }
  }

  const previousState = project.state
  try {
    await runAgent(project.totalumProjectId, buildFollowupAgentPrompt(trimmed), {
      userId,
      priority: buildProfile.computePriority,
      tier: buildProfile.tier,
    })
    await store.updateBuildRun(run.id, { status: "running" })
    await store.updateProject(projectId, { state: "building" })
    return { ok: true, status: 200, code: "OK", buildRunId: run.id, tier, creditsCharged: creditsNeeded }
  } catch (providerError) {
    await releaseReservation({ userId, amount: creditsNeeded, buildId: run.id, reason: "Agent provider failure", projectId })
    await store.updateBuildRun(run.id, { status: "failed", error: (providerError as Error).message })
    await store.updateProject(projectId, { state: previousState })
    throw providerError
  }
}

// ─── Deploy ──────────────────────────────────────────────────────────────────

export interface StartDeployResult {
  ok: boolean
  status: number
  code: string
  message?: string
  deployRunId?: string
  creditsCharged?: number
}

export async function startProjectDeploy(userId: string, projectId: string): Promise<StartDeployResult> {
  await checkRateLimit({ action: "project_deploy", identifier: userId, limit: 10, windowMs: 24 * 60 * 60 * 1000 })

  const project = await store.getProject(projectId)
  if (!project || project.userId !== userId) {
    return { ok: false, status: 404, code: "UNAUTHORIZED_PROJECT_ACCESS", message: "We couldn't find this project." }
  }
  const infrastructureBlocked = infrastructureDenial(project.infrastructure)
  if (infrastructureBlocked) {
    return { ok: false, status: 402, code: infrastructureBlocked.code, message: infrastructureBlocked.message }
  }
  if (isConnectedBusiness(project)) {
    return { ok: false, status: 409, code: "NOT_A_BUILD_PROJECT", message: CONNECTED_BUSINESS_BUILD_BLOCKED }
  }
  if (!project.totalumProjectId) {
    return { ok: false, status: 400, code: "NO_TOTALUM_PROJECT", message: "This project hasn't been built yet." }
  }
  if (project.state === "building" || project.state === "deploying") {
    return { ok: false, status: 409, code: "BUSY", message: "Please wait for the current operation to finish." }
  }
  const hasExistingSubdomain =
    project.deployment?.status === "success" ||
    Boolean(project.deployment?.productionUrl) ||
    project.state === "deployed" ||
    (project.deploymentHistory ?? []).some((entry) => entry.status === "success")
  const deployDenied = await authorizeProductionWork(userId, "deploy", { hasExistingSubdomain })
  if (deployDenied) {
    return {
      ok: false,
      status: 402,
      code: deployDenied.code ?? "PLAN_LIMIT",
      message: deployDenied.reason ?? "Your plan does not include hosting a production business.",
    }
  }
  if (!isTotalumConfigured()) {
    return { ok: false, status: 503, code: "PROVIDER_NOT_CONFIGURED", message: "Deployment service is not connected." }
  }

  const deployCost = (await getDeploymentCosts()).deployCost
  const available = await getAvailableCredits(userId)
  if (available < deployCost) {
    return { ok: false, status: 402, code: "INSUFFICIENT_CREDITS", message: `Deploying requires ${deployCost.toLocaleString()} credits. Available: ${available.toLocaleString()}.` }
  }

  const subdomainReservation = hasExistingSubdomain ? {} : await reserveSubdomainSlot(userId, projectId)
  if (subdomainReservation.denial) {
    return { ok: false, status: 402, code: subdomainReservation.denial.code, message: subdomainReservation.denial.message }
  }
  if (subdomainReservation.busy) {
    return { ok: false, status: 409, code: subdomainReservation.busy.code, message: subdomainReservation.busy.message }
  }
  const subdomainHoldId = subdomainReservation.holdId

  const previousState = project.state
  const claimed = await store.claimBuildSlot(projectId, { state: "deploying" })
  if (!claimed) {
    if (subdomainHoldId) await releaseSubdomainSlot(userId, projectId)
    return { ok: false, status: 409, code: "BUSY", message: "Please wait for the current operation to finish." }
  }

  // Already-deployed check via provider status (same as the REST route).
  try {
    const deployStatus = await getDeploymentStatus(project.totalumProjectId)
    if (deployStatus.status === "deploying") {
      if (subdomainHoldId) await releaseSubdomainSlot(userId, projectId)
      await store.updateProject(projectId, { state: previousState })
      return { ok: false, status: 409, code: "DEPLOYMENT_RUNNING", message: "A deployment is already in progress." }
    }
  } catch (err) {
    if (err instanceof Error && err.message.includes("PROJECT_NOT_FOUND")) {
      if (subdomainHoldId) await releaseSubdomainSlot(userId, projectId)
      await store.updateProject(projectId, { state: previousState })
      return { ok: false, status: 404, code: "TOTALUM_PROJECT_NOT_FOUND", message: "This project wasn't found in the deployment service. Try rebuilding the project first." }
    }
    // Other status-check failures proceed with deploy (same as the route).
  }

  const runId = cryptoId()
  const reserved = await reserveCredits({ userId, amount: deployCost, buildId: runId, reason: "Production deployment", projectId })
  if (!reserved) {
    if (subdomainHoldId) await releaseSubdomainSlot(userId, projectId)
    await store.updateProject(projectId, { state: previousState })
    return { ok: false, status: 402, code: "INSUFFICIENT_CREDITS", message: "Could not reserve credits for deployment." }
  }

  const deployStartTime = Date.now()
  const buildProfile = await totalumBuildProfileForUser(userId, "build")
  try {
    await store.appendEvent(projectId, event("deploy", "Starting production deployment..."))

    const result = await deployProject(project.totalumProjectId, {
      userId,
      priority: buildProfile.computePriority,
    })
    void result

    try {
      await store.appendDeploymentRecord(projectId, {
        id: runId,
        startedAt: deployStartTime,
        status: "deploying",
        creditsCharged: deployCost,
      })
    } catch (err) {
      logger.warn("service.project-actions", "failed to record deployment history (non-fatal)", { projectId })
    }

    try {
      const peCol = await publishEventsColSafe()
      await peCol.insertOne({
        _id: new (await import("mongodb")).ObjectId(),
        id: runId,
        userId,
        projectId,
        projectName: project.name,
        eventType: "subdomain" as const,
        status: "started" as const,
        creditsCharged: deployCost,
        createdAt: deployStartTime,
      })
    } catch (err) {
      logger.warn("service.project-actions", "failed to record publish analytics (non-fatal)", { projectId })
    }

    await store.appendEvent(projectId, event("deploy", "Deployment started — publishing to production (typically 3–5 minutes)."))
    return { ok: true, status: 200, code: "OK", deployRunId: runId, creditsCharged: deployCost, message: "Deployment started. This typically takes 3-5 minutes." }
  } catch (providerError) {
    await releaseReservation({ userId, amount: deployCost, buildId: runId, reason: "Deployment failure", projectId })
    if (subdomainHoldId) await releaseSubdomainSlot(userId, projectId)
    const errorMessage = providerError instanceof Error ? providerError.message : "Deployment failed"
    const isProjectNotFound = errorMessage.includes("PROJECT_NOT_FOUND") || errorMessage.includes("404")
    const userMessage = isProjectNotFound
      ? "This project wasn't found in the deployment service. The build may have failed or been deleted. Try rebuilding the project first."
      : errorMessage

    try {
      await store.updateDeploymentRecord(projectId, runId, { status: "failed", completedAt: Date.now(), error: userMessage })
    } catch {
      // non-fatal
    }
    try {
      const peCol = await publishEventsColSafe()
      await peCol.updateOne({ id: runId }, { $set: { status: "failed", error: userMessage, durationMs: Date.now() - deployStartTime } })
    } catch {
      // non-fatal
    }
    await store.updateProject(projectId, {
      state: "ready",
      deployment: {
        ...(project.deployment ?? { id: cryptoId(), status: "idle", updatedAt: Date.now() }),
        status: "failed",
        error: userMessage,
        updatedAt: Date.now(),
      },
    })
    await store.appendEvent(projectId, event("deploy", `Deployment failed: ${userMessage}`, "error"))
    throw providerError
  }
}

async function publishEventsColSafe() {
  const { publishEventsCol } = await import("@/lib/db/collections")
  return publishEventsCol()
}

// ─── Plan section update (accepted proposal or direct section edit) ─────────

export interface ApplySectionUpdateResult {
  ok: boolean
  status: number
  code: string
  message?: string
  section?: string
  label?: string
  value?: string
}

/** Generalizes the PATCH sectionUpdate path: validated, section-level plan
 * mutation with decision notes and cached-analysis bookkeeping. Used by the
 * REST PATCH route AND the Co-founder apply_plan_update tool. */
export async function applyPlanSectionUpdate(
  userId: string,
  projectId: string,
  params: {
    section: string
    value: unknown
    acceptedProposal?: { id: string } | null
    /** Co-founder provenance is recorded on the audit event. */
    viaCofounder?: boolean
  },
): Promise<ApplySectionUpdateResult> {
  const project = await store.getProject(projectId)
  if (!project || project.userId !== userId) {
    return { ok: false, status: 404, code: "UNAUTHORIZED_PROJECT_ACCESS", message: "We couldn't find this project." }
  }
  const section = typeof params.section === "string" ? params.section : ""
  if (!getPlanSection(section)) {
    return { ok: false, status: 422, code: "VALIDATION", message: "Unknown plan section." }
  }
  const validated = validatePlanSectionValue(section, params.value)
  if (!validated.ok) {
    return { ok: false, status: 422, code: "VALIDATION", message: validated.error }
  }
  const current = project.specification
  if (!current) {
    return { ok: false, status: 409, code: "VALIDATION", message: "This project has no plan yet." }
  }

  let decisionNote: string | null = null
  let acceptedProposal: PlanProposal | null = null
  if (params.acceptedProposal) {
    acceptedProposal = (project.planAnalysis?.proposals ?? []).find((p) => p.id === params.acceptedProposal?.id) ?? null
    decisionNote = acceptedProposal
      ? decisionForProposal(acceptedProposal)
      : `Updated ${getPlanSection(section)?.label ?? section}`
  }

  // Accepted proposals carry AI prose; direct edits replace list catalogs.
  const nextSpec = applySectionUpdate(current, section as PlanSectionId, validated.value, {
    mode: acceptedProposal ? "proposal" : "manual",
  })
  const reparsed = ApplicationSpecificationSchema.safeParse(nextSpec)
  if (!reparsed.success) {
    return { ok: false, status: 422, code: "VALIDATION", message: "The proposed value is invalid for this section." }
  }

  const patch: Record<string, unknown> = {
    specification: reparsed.data,
    specSanitized: false,
  }
  if (decisionNote) {
    patch.planUpdateNotes = [...(project.planUpdateNotes ?? []), decisionNote].slice(-50)
  }
  if (project.planAnalysis) {
    const health = computePlanHealth(reparsed.data)
    patch.planAnalysis = {
      ...project.planAnalysis,
      healthPercent: health.percent,
      proposals: (project.planAnalysis.proposals ?? []).filter(
        (p: PlanProposal) => !(acceptedProposal && p.id === acceptedProposal.id) && p.section !== section,
      ),
      findings: (project.planAnalysis.findings ?? []).filter((f: { section: string }) => f.section !== section),
    }
  }

  await store.updateProject(projectId, patch)
  const label = getPlanSection(section)?.label ?? section
  const evt: ProjectEvent = {
    id: cryptoId(),
    at: Date.now(),
    level: "info",
    stage: params.viaCofounder ? "cofounder" : "plan",
    message: decisionNote ?? `📝 Plan section updated: ${section}`,
  }
  await store.appendEvent(projectId, evt)
  return { ok: true, status: 200, code: "OK", section, label, value: validated.value }
}

/** Stop the build agent (LOW_RISK_WRITE). Same checks as the stop route. */
export async function stopProjectBuild(userId: string, projectId: string): Promise<{ ok: boolean; status: number; code: string; message?: string }> {
  const { stopAgent } = await import("@/lib/integrations/totalum/service")
  const project = await store.getProject(projectId)
  if (!project || project.userId !== userId) {
    return { ok: false, status: 404, code: "UNAUTHORIZED_PROJECT_ACCESS", message: "We couldn't find this project." }
  }
  if (!project.totalumProjectId) {
    return { ok: false, status: 400, code: "NO_TOTALUM_PROJECT", message: "This project hasn't been built yet." }
  }
  if (!isTotalumConfigured()) {
    return { ok: false, status: 503, code: "PROVIDER_NOT_CONFIGURED", message: "Build service is not connected." }
  }
  const result = await stopAgent(project.totalumProjectId)
  await store.appendEvent(projectId, event("cofounder", "Build stopped via Co-founder"))
  return { ok: true, status: 200, code: "OK", message: result.message }
}
