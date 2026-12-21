import { requireUser } from "@/lib/auth/session"
import { store, cryptoId } from "@/lib/store/store"
import { fail, failInsufficientCredits, handleRouteError, ok } from "@/lib/api/respond"
import { checkRateLimit } from "@/lib/auth/rate-limit"
import { reserveCredits, releaseReservation, getAvailableCredits } from "@/lib/billing/credit-service"
import { classifyComplexity, getTierCost } from "@/lib/credits/credits"
import { launchProject, getProject, runAgent, isTotalumConfigured } from "@/lib/integrations/totalum/service"
import { totalumBuildProfileForUser } from "@/lib/integrations/totalum/build-profile-server"
import { holdTotalumPromptLease, releaseTotalumAdmissionForProject } from "@/lib/integrations/totalum/admission"
import { reconcileAmbiguousLaunch } from "@/lib/analysis/launch-reconcile"
import { isLaunchTimeout, TotalumError } from "@/lib/integrations/totalum/errors"
import { prepareRequestedProjectId } from "@/lib/projects/project-actions"
import { authorizeProductionWork } from "@/lib/billing/entitlements/require"
import { initializeProjectInfrastructure } from "@/lib/infrastructure/service"
import { getInfrastructurePlan } from "@/lib/infrastructure/plans"
import { buildInitialBuildPrompt } from "@/lib/analysis/prompt-builder"
import { githubBuildContext } from "@/lib/analysis/github-context"
import { ApplicationSpecificationSchema } from "@/lib/types/specification"
import { logger } from "@/lib/logging/logger"
import type { BuildRun, ProjectEvent } from "@/lib/types/project"
import type { LaunchProjectResponse } from "@/lib/integrations/totalum/types"
import { infrastructureDenial } from "@/lib/infrastructure/access"

function event(stage: string, message: string, level: ProjectEvent["level"] = "info"): ProjectEvent {
  return { id: cryptoId(), at: Date.now(), level, stage, message }
}

/**
 * Launches the initial full-stack build (spec sections 7–12).
 * Flow: validate ownership + spec -> reserve Atai Credits -> launch
 * Totalum project -> persist totalumProjectId -> set state building. On any
 * provider failure the reservation is fully refunded.
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser()
    const userId = user.id
    const { id } = await params

    // Rate-limit build initiation: 5 builds per hour per user.
    await checkRateLimit({
      action: "project_build",
      identifier: userId,
      limit: 5,
      windowMs: 60 * 60 * 1000,
    })

    const project = await store.getProject(id)
    if (!project || project.userId !== userId) return fail("UNAUTHORIZED_PROJECT_ACCESS", "We couldn't find this project.", 404)
    const infrastructureBlocked = infrastructureDenial(project.infrastructure)
    if (infrastructureBlocked) return fail(infrastructureBlocked.code, infrastructureBlocked.message, 402)

    // Fast-path check for a friendlier error; the actual guard against a
    // duplicate concurrent build is the atomic `claimBuildSlot` call below.
    if (project.state === "building" || project.state === "deploying") {
      return fail("AGENT_RUNNING", "This project is already being built.", 409)
    }

    const planDenied = await authorizeProductionWork(userId, "buildProduction", {
      hasExistingProductionApp: Boolean(project.totalumProjectId),
    })
    if (planDenied) {
      return fail(
        planDenied.code ?? "PLAN_LIMIT",
        planDenied.reason ?? "Your plan does not include production builds.",
        402,
      )
    }

    // Allow the client to submit edited spec + additional instructions.
    const body = (await req.json().catch(() => ({}))) as { specification?: unknown; requestedProjectId?: string }
    if (body.specification) {
      const parsed = ApplicationSpecificationSchema.safeParse(body.specification)
      if (!parsed.success) return fail("VALIDATION", "The application plan is invalid.", 422)
      await store.updateProject(id, { specification: parsed.data })
      project.specification = parsed.data
    }
    if (!project.specification) return fail("VALIDATION", "This project has no application plan yet.", 409)

    if (!isTotalumConfigured()) {
      return fail(
        "PROVIDER_NOT_CONFIGURED",
        "The build engine isn't connected yet. Add your Totalum API key to enable building.",
        503,
      )
    }

    const preparedProjectId = await prepareRequestedProjectId(project, body.requestedProjectId)
    if (!preparedProjectId.ok) {
      return fail(preparedProjectId.code, preparedProjectId.message, preparedProjectId.status)
    }
    const requestedProjectId = preparedProjectId.requestedProjectId

    // 1. Determine tier and reserve credits. Price with the project's pipeline
    // mode so the manual path charges exactly what the automatic pipeline
    // (lib/analysis/pipeline.ts) and the Build button display for the same
    // project — a heavy-mode project must not be quoted heavy and charged legacy.
    const tier = project.specification.complexity ?? classifyComplexity(project.specification)
    const pipelineMode = project.pipelineMode ?? "legacy"
    const creditsNeeded = await getTierCost(tier, pipelineMode)
    const buildProfile = await totalumBuildProfileForUser(userId, "build")
    const run: BuildRun = {
      id: cryptoId(),
      userId,
      mirrorProjectId: id,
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

    // 1b. Atomically claim the build slot. This is the real guard against a
    // duplicate concurrent build — it can only succeed once per project
    // while state is outside {building, deploying} (see claimBuildSlot),
    // closing the check-then-act window the earlier state check above left
    // open between two simultaneous requests.
    const claimed = await store.claimBuildSlot(id, { state: "building" })
    if (!claimed) {
      await store.updateBuildRun(run.id, { status: "failed", error: "build already in progress" })
      return fail("AGENT_RUNNING", "This project is already being built.", 409)
    }

    const available = await getAvailableCredits(userId)
    if (available < creditsNeeded) {
      await store.updateBuildRun(run.id, { status: "failed", error: "insufficient credits" })
      await store.updateProject(id, { state: project.state })
      return failInsufficientCredits({
        required: creditsNeeded,
        available,
        message: `You don't have enough credits for this build. Required: ${creditsNeeded.toLocaleString()}, Available: ${available.toLocaleString()}.`,
      })
    }

    const modeLabel = pipelineMode === "heavy" ? "Heavy Mode" : "Legacy"
    const reserved = await reserveCredits({ userId, amount: creditsNeeded, buildId: run.id, reason: `${tier.charAt(0).toUpperCase() + tier.slice(1)} application build (${modeLabel})`, projectId: id })
    if (!reserved) {
      await store.updateBuildRun(run.id, { status: "failed", error: "insufficient credits" })
      await store.updateProject(id, { state: project.state })
      return failInsufficientCredits({
        required: creditsNeeded,
        available,
        message: "You don't have enough credits for this build.",
      })
    }

    // 2. Launch the Totalum project.
    const previousState = project.state
    try {
      // A previous launch created the provider project but its first prompt did
      // not start. Reuse it instead of creating a suffixed duplicate.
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
          await store.updateProject(id, { state: "building", totalumProjectId: project.totalumProjectId })
          if (!project.infrastructure) {
            await initializeProjectInfrastructure(id, project.totalumProjectId).catch((e) => {
              logger.error("api.projects.build", "infrastructure init failed", { id, error: (e as Error).message })
            })
          }
          await store.appendEvent(id, event("build", "Resumed the build and sent your plan to the AI agent."))
          return ok({ buildRunId: run.id, totalumProjectId: project.totalumProjectId, state: "building" })
        }
        await releaseReservation({ userId, amount: creditsNeeded, buildId: run.id, reason: "Build provider already has a run", projectId: id })
        await store.updateBuildRun(run.id, { status: "failed", error: "provider project already has a build" })
        return fail("AGENT_RUNNING", "This project is already being built in the build engine. Please wait for it to finish.", 409)
      }

      // Determine infrastructure cap for the Totalum project
      const defaultPlan = getInfrastructurePlan(project.infrastructure?.planId ?? "testing")
      const infraCap = defaultPlan?.totalumInfrastructureCredits ?? 5

      let launch: LaunchProjectResponse
      try {
        launch = await launchProject(
          {
            projectId: requestedProjectId,
            prompt: run.prompt,
            tier: buildProfile.tier,
            ...(buildProfile.engineVersion === "v2" ? { engineVersion: "v2" as const } : {}),
            maxInfrastructureCreditsPerMonth: infraCap,
          },
          { userId, priority: buildProfile.computePriority },
        )
      } catch (launchError) {
        // A timeout or dropped acknowledgement does not mean the build did not
        // start. Ask Totalum before refunding or marking the run failed.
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
      await store.updateProject(id, {
        state: "building",
        totalumProjectId: launch.projectId,
      })

      // Initialize infrastructure subscription if not already set
      if (!project.infrastructure) {
        await initializeProjectInfrastructure(id, launch.projectId).catch((e) => {
          logger.error("api.projects.build", "infrastructure init failed", { id, error: (e as Error).message })
        })
      }

      await store.appendEvent(id, event("build", "Build started"))
      return ok({ buildRunId: run.id, totalumProjectId: launch.projectId, state: "building" })
    } catch (providerError) {
      // The provider project exists; only its first prompt did not start.
      // Keep the build active so the status poll can send the stored prompt to
      // the idle agent instead of refunding a project that already exists.
      if (providerError instanceof TotalumError && providerError.code === "AGENT_NOT_STARTED" && providerError.projectId) {
        await store.updateBuildRun(run.id, { status: "running", totalumProjectId: providerError.projectId })
        await store.updateProject(id, { state: "building", totalumProjectId: providerError.projectId })
        await store.appendEvent(id, event("build", "Your project is ready — sending the plan to the builder now.", "warn"))
        return ok({ buildRunId: run.id, totalumProjectId: providerError.projectId, state: "building" })
      }
      // 3. Refund on provider failure.
      await releaseReservation({ userId, amount: creditsNeeded, buildId: run.id, reason: "Build provider failure", projectId: id })
      await store.updateBuildRun(run.id, { status: "failed", error: (providerError as Error).message })
      await store.updateProject(id, { state: previousState })
      await store.appendEvent(id, event("build", "Build could not be started. Credits were refunded.", "error"))
      throw providerError
    }
  } catch (e) {
    return handleRouteError("api.projects.build", e)
  }
}
