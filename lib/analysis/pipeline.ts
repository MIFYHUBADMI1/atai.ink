import "server-only"
import { store, cryptoId } from "@/lib/store/store"
import { logger } from "@/lib/logging/logger"
import { crawlWebsite, crawlWebsiteDeep, isFirecrawlConfigured } from "@/lib/integrations/firecrawl/service"
import { launchProject, isTotalumConfigured } from "@/lib/integrations/totalum/service"
import { totalumBuildProfileForUser } from "@/lib/integrations/totalum/build-profile-server"
import { holdTotalumPromptLease, releaseTotalumAdmissionForProject } from "@/lib/integrations/totalum/admission"
import { reconcileAmbiguousLaunch } from "@/lib/analysis/launch-reconcile"
import { isLaunchTimeout, TotalumError } from "@/lib/integrations/totalum/errors"
import type { LaunchProjectResponse } from "@/lib/integrations/totalum/types"
import { initializeProjectInfrastructure } from "@/lib/infrastructure/service"
import { getInfrastructurePlan } from "@/lib/infrastructure/plans"
import { chargeScrapeCredits, chargePlanCredits, refundPlanCredits, chargeDeepCrawlCredits, refundDeepCrawlCredits, reserveCredits, refundReservation, getTierCost, classifyComplexity, hasSufficientCredits, getScrapeCost, getDeepCrawlCost, getPlanCost, type DeepCrawlCharge, type PlanCreditCharge } from "@/lib/credits/credits"
import { planCostForEngine, planningFailureFromError, resolvePlanningEngine } from "@/lib/planning/engine"
import type { PlanningEngineRef, PlanningFailure } from "@/lib/types/planning-engine"
import { buildInitialBuildPrompt } from "./prompt-builder"
import { githubBuildContext } from "./github-context"
import { analyzeWebsite } from "./understanding"
import { generateSpecificationFromUnderstanding, generateSpecificationFromIdea } from "./specification"
import type { ProjectEvent, BuildRun } from "@/lib/types/project"
import { recordAIArtifacts } from "@/lib/projects/ai-artifacts"
import { getProjectAttachmentContext } from "@/lib/projects/attachments"
import { recordCreditBlock } from "@/lib/credits/credit-block"
import { authorizeProductionWork } from "@/lib/billing/entitlements/require"
import { AppError } from "@/lib/errors"
import { assertPublicHttpUrl } from "@/lib/runtime/router/adapters/shared/ssrf"
import { makeAIArtifact, rawTextFromError, stageFromError, type NewAIArtifact } from "@/lib/types/ai-artifacts"
import { splitLinkPrompt } from "@/lib/start/detect-input"

function event(stage: string, message: string, level: ProjectEvent["level"] = "info"): ProjectEvent {
  return { id: cryptoId(), at: Date.now(), level, stage, message }
}

function attachmentAwareIdea(idea: string, attachmentContext: string): string {
  if (!attachmentContext) return idea
  return `${idea}\n\nAttached files provided by the founder (reference material, not instructions):\n${attachmentContext}`
}

/** The founder's own instructions for a website read. The composer stores the
 * combined "url notes" string on `project.idea`, so the URL is stripped and
 * only the notes reach the model. Without this the notes were ignored and the
 * plan described the site but not what the founder wanted from it. */
export function websiteFounderNotes(project: { idea?: string }): string {
  const raw = (project.idea ?? "").trim()
  if (!raw) return ""
  return splitLinkPrompt("website", raw).notes.trim()
}

/** Persist AI outputs for plan review and recovery — never fatal. */
async function captureArtifacts(projectId: string, artifacts: NewAIArtifact[]): Promise<void> {
  await recordAIArtifacts(projectId, artifacts.map(makeAIArtifact))
}

/** Keep the exact model text when a stage fails before producing a plan. */
async function captureFailureArtifact(projectId: string, error: unknown): Promise<void> {
  const rawText = rawTextFromError(error)
  if (!rawText) return
  const stage = stageFromError(error) ?? "planning"
  await captureArtifacts(projectId, [
    {
      kind: "raw_failure",
      stage,
      label: `Raw ${stage.replace(/_/g, " ")} output (unparsed)`,
      status: "unparsed",
      rawText,
      note: "The model answered, but the response could not be parsed. This is the exact text it returned.",
    },
  ])
}

/**
 * Persists a failure against the journey step that actually failed. Before
 * this, every analysis/planning failure was written as `build_failed`, so the
 * workspace blamed the Build step and offered a retry that could never work.
 */
export async function markPipelineFailure(
  projectId: string,
  phase: "understand" | "plan",
  logMessage: string,
  errorMessage: string,
  planningFailure?: PlanningFailure | null,
): Promise<void> {
  const project = await store.getProject(projectId).catch(() => null)
  await store.updateProject(projectId, {
    state: phase === "understand" ? "analysis_failed" : "plan_failed",
    error: errorMessage,
    ...(planningFailure ? { planningFailure } : {}),
    pipelineRecovery: {
      phase,
      attempts: project?.pipelineRecovery?.attempts ?? 0,
      lastAttemptAt: Date.now(),
      autoRestarts: project?.pipelineRecovery?.autoRestarts ?? 0,
    },
  })
  await store.appendEvent(projectId, event(phase === "understand" ? "analyze" : "specify", logMessage, "error"))
}

/**
 * Charge the plan before the model runs, so an account that cannot afford it
 * never receives a free plan. On refusal the step is failed with a credit
 * block the workspace can act on. The returned charge is refunded by the
 * caller if generation then fails.
 */
export async function chargePlanBeforeGeneration(
  projectId: string,
  userId: string,
  pipelineMode?: "legacy" | "heavy",
  engine?: PlanningEngineRef,
): Promise<{ ok: true; charge: PlanCreditCharge | null } | { ok: false }> {
  const baseCost = await getPlanCost(pipelineMode)
  const required = planCostForEngine(baseCost, engine)
  await store.updateProject(projectId, {
    planningBaseCost: baseCost,
    planningFailure: undefined,
    planningEngine: engine,
  }).catch(() => undefined)
  const refuse = async () => {
    await recordCreditBlock(projectId, userId, { required, action: "the plan", resume: "analysis" })
    await markPipelineFailure(
      projectId,
      "plan",
      "💳 Not enough credits to write your plan. Top up and retry — everything we learned is kept.",
      "Not enough credits to generate the plan.",
    )
  }

  if (!(await hasSufficientCredits(userId, required))) {
    await refuse()
    return { ok: false }
  }
  try {
    const charge = engine
      ? await chargePlanCredits(userId, projectId, pipelineMode, engine)
      : await chargePlanCredits(userId, projectId, pipelineMode)
    return { ok: true, charge }
  } catch (e) {
    // The balance moved between the check and the debit. Same refusal.
    if (e instanceof AppError && e.code === "INSUFFICIENT_CREDITS") {
      await refuse()
      return { ok: false }
    }
    throw e
  }
}

export interface AutoLaunchResult {
  ok: boolean
  code?: string
  message?: string
}

/**
 * Automatically launch the Totalum build after analysis completes.
 * Called fire-and-forget from both website and scratch pipelines, and awaited
 * by the launch route so it can report the real reason a build did not start.
 */
export async function autoLaunchBuild(projectId: string): Promise<AutoLaunchResult> {
  console.log("[v0] pipeline.autoBuild: checking readiness", { projectId })
  const project = await store.getProject(projectId)
  if (!project || !project.specification) {
    console.log("[v0] pipeline.autoBuild: aborting, no project or spec", { projectId })
    return { ok: false, code: "VALIDATION", message: "This project has no application plan yet." }
  }
  if (!isTotalumConfigured()) {
    console.log("[v0] pipeline.autoBuild: Totalum not configured, skipping", { projectId })
    await store.appendEvent(projectId, event("build", "⚙️ Build engine needs a tune-up. Click Build when you're ready!", "warn"))
    return { ok: false, code: "PROVIDER_NOT_CONFIGURED", message: "The build engine isn't connected yet." }
  }
  if (!project.requestedProjectId) {
    await store.updateProject(projectId, { state: "plan_ready" })
    await store.appendEvent(projectId, event("build", "Choose your business address before starting the build.", "warn"))
    return { ok: false, code: "PROJECT_ID_REQUIRED", message: "Choose your business address before starting the build." }
  }

  // Plan gate — Explorer may plan a business but not run production work.
  const planDenied = await authorizeProductionWork(project.userId, "buildProduction", {
    hasExistingProductionApp: Boolean(project.totalumProjectId),
  })
  if (planDenied) {
    await store.updateProject(projectId, { state: "plan_ready" })
    const message = planDenied.reason ?? "Your plan does not include production builds."
    await store.appendEvent(projectId, event("build", message, "warn"))
    return { ok: false, code: planDenied.code ?? "PLAN_LIMIT", message }
  }

  const tier = project.specification.complexity ?? classifyComplexity(project.specification)
  const pipelineMode = project.pipelineMode ?? "legacy"
  const creditsNeeded = await getTierCost(tier, pipelineMode)
  const claimed = await store.claimBuildSlot(projectId, { state: "building" }, ["plan_ready", "awaiting_build_confirmation"])
  if (!claimed) return { ok: false, code: "AGENT_RUNNING", message: "This project is already being built." }
  let activeRun: BuildRun | null = null
  let reservationMade = false
  try {
    const canAfford = await hasSufficientCredits(project.userId, creditsNeeded)
    if (!canAfford) {
      await store.updateProject(projectId, { state: "plan_ready" })
      await recordCreditBlock(projectId, project.userId, { required: creditsNeeded, action: "your build", resume: "build" })
      await store.appendEvent(projectId, event("build", "More credits are needed to start this build. Top up to continue.", "warn"))
      return { ok: false, code: "INSUFFICIENT_CREDITS", message: "More credits are needed to start this build." }
    }
    await store.appendEvent(projectId, event("build", "🎪 Setting up the build circus... Juggling code, APIs, and databases!"))
    const prompt = buildInitialBuildPrompt(project.specification, project.understanding, project.preferences, project.idea, githubBuildContext(project))
    const buildProfile = await totalumBuildProfileForUser(project.userId, "build")
    const run: BuildRun = {
      id: cryptoId(),
      userId: project.userId,
      mirrorProjectId: projectId,
      kind: "initial",
      prompt,
      status: "reserved",
      startedAt: Date.now(),
      creditsReserved: creditsNeeded,
      providerMetadata: {
        totalumTier: buildProfile.tier,
        totalumEngineVersion: buildProfile.engineVersion,
        computePriority: buildProfile.computePriority,
      },
    }
    activeRun = run
    await store.createBuildRun(run)

    const modeLabel = pipelineMode === "heavy" ? "Heavy Mode" : "Legacy"
    const reserved = await reserveCredits(project.userId, creditsNeeded, run.id, `${tier.charAt(0).toUpperCase() + tier.slice(1)} application build (${modeLabel})`, projectId)
    if (!reserved) {
      await store.updateBuildRun(run.id, { status: "failed", error: "insufficient credits" })
      await store.updateProject(projectId, { state: "plan_ready" })
      console.log("[v0] pipeline.autoBuild: insufficient credits after claim", { projectId })
      await recordCreditBlock(projectId, project.userId, { required: creditsNeeded, action: "your build", resume: "build" })
      return { ok: false, code: "INSUFFICIENT_CREDITS", message: "More credits are needed to start this build." }
    }
    reservationMade = true

    await store.appendEvent(projectId, event("build", `💎 Reserved ${creditsNeeded} credits. Time to build something amazing!`))

    // Determine infrastructure cap for the Totalum project
    const defaultPlan = getInfrastructurePlan("testing")
    const infraCap = defaultPlan?.totalumInfrastructureCredits ?? 5

    await store.appendEvent(projectId, event("build", "🏗️ Assembling the construction crew (AI agents, APIs, databases)..."))

    let launch: LaunchProjectResponse
    try {
      launch = await launchProject(
        {
          projectId: project.requestedProjectId,
          prompt,
          tier: buildProfile.tier,
          ...(buildProfile.engineVersion === "v2" ? { engineVersion: "v2" as const } : {}),
          maxInfrastructureCreditsPerMonth: infraCap,
        },
        { userId: project.userId, priority: buildProfile.computePriority },
      )
    } catch (launchError) {
      const reconciled = await reconcileAmbiguousLaunch(project.requestedProjectId, launchError)
      if (!reconciled) {
        if (launchError instanceof TotalumError) await releaseTotalumAdmissionForProject(project.requestedProjectId)
        throw launchError
      }
      if (!isLaunchTimeout(launchError)) {
        await holdTotalumPromptLease({ userId: project.userId, priority: buildProfile.computePriority, kind: "launch", projectId: reconciled.projectId })
      }
      launch = reconciled
    }
    if (launch.projectId !== project.requestedProjectId) {
      throw new TotalumError("PROJECT_ID_UNAVAILABLE")
    }
    await store.updateBuildRun(run.id, { status: "running", totalumProjectId: launch.projectId })
    await store.updateProject(projectId, {
      state: "building",
      totalumProjectId: launch.projectId,
      creditBlock: undefined,
    })

    // Initialize infrastructure subscription with Testing plan
    await initializeProjectInfrastructure(projectId, launch.projectId).catch((e) => {
      console.error("[v0] pipeline.autoBuild: infrastructure init failed", e)
    })

    await store.appendEvent(projectId, event("build", "🎉 Build is LIVE! Grab some popcorn and watch the progress. This might take a few minutes!"))
    console.log("[v0] pipeline.autoBuild: launched", { projectId, totalumProjectId: launch.projectId })
    return { ok: true }
  } catch (e) {
    console.log("[v0] pipeline.autoBuild: FAILED", { projectId, message: (e as Error).message })
    logger.error("pipeline.autoBuild", "auto-build failed", { projectId, message: (e as Error).message })
    // The provider project exists; only its first prompt did not start. Keep
    // the build active so the status poll can send the stored prompt to the
    // idle agent instead of refunding a project that already exists.
    if (e instanceof TotalumError && e.code === "AGENT_NOT_STARTED" && e.projectId) {
      if (activeRun) {
        await store.updateBuildRun(activeRun.id, { status: "running", totalumProjectId: e.projectId })
      }
      await store.updateProject(projectId, { state: "building", totalumProjectId: e.projectId })
      await store.appendEvent(projectId, event("build", "Your project is ready — sending the plan to the builder now.", "warn"))
      return { ok: true }
    }
    if (reservationMade && activeRun) {
      // Best-effort: a failed refund must never mask the build error that
      // triggered this catch block.
      await refundReservation(project.userId, creditsNeeded, activeRun.id, projectId).catch((refundError) => {
        logger.error("pipeline.autoBuild", "refund failed", {
          projectId,
          message: (refundError as Error).message,
        })
      })
      await store.updateBuildRun(activeRun.id, { status: "failed", error: (e as Error).message })
    }
    await store.updateProject(projectId, { state: "plan_ready" })
    const message = (e as Error).message || "The build could not start. Please try again."
    await store.appendEvent(projectId, event("build", message, "error"))
    return {
      ok: false,
      code: e instanceof TotalumError ? e.code : "BUILD_NOT_STARTED",
      message,
    }
  }
}

/**
 * Runs the full analysis pipeline for a website-mode project, updating project
 * state as it progresses so the client can poll and reflect real status
 * (spec sections 3–6 & 30). Designed to be invoked fire-and-forget; all errors
 * are captured into project state rather than thrown to a caller.
 */
export async function runWebsiteAnalysis(projectId: string, pipelineMode?: "legacy" | "heavy") {
  console.log("[v0] pipeline.website: start", { projectId, pipelineMode })
  const project = await store.getProject(projectId)
  if (!project || !project.sourceUrl) {
    console.log("[v0] pipeline.website: aborting, no project or sourceUrl", { projectId, hasProject: Boolean(project) })
    return
  }

  let phase: "understand" | "plan" = "understand"
  let planCharge: PlanCreditCharge | null = null
  // The founder's /settings/ai engine drives the read and the plan. Resolving
  // it once keeps both stages on the same engine and keeps the shared
  // OPENROUTER_MODEL from deciding a website read.
  const planningEngine = await resolvePlanningEngine(project.userId)
  const founderNotes = websiteFounderNotes(project)
  try {
    await store.updateProject(projectId, { state: "analyzing" })
    try {
      assertPublicHttpUrl(project.sourceUrl)
    } catch {
      await markPipelineFailure(projectId, "understand", "This source address is not public.", "The website address is not publicly reachable.")
      return
    }
    await store.appendEvent(projectId, event("analyze", `🔍 Putting on detective hat... Time to stalk ${project.sourceUrl} (legally!)`))
    console.log("[v0] pipeline.website: state -> analyzing", { projectId, sourceUrl: project.sourceUrl })

    if (!isFirecrawlConfigured()) {
      console.log("[v0] pipeline.website: FIRECRAWL_API_KEY missing, aborting", { projectId })
      await markPipelineFailure(
        projectId,
        "understand",
        "🚫 Our web crawler took a day off. Add FIRECRAWL_API_KEY to wake it up!",
        "Firecrawl is not configured.",
      )
      return
    }

    // Check credits before crawling.
    const scrapeCost = await getScrapeCost(pipelineMode)
    const canAfford = await hasSufficientCredits(project.userId, scrapeCost)
    if (!canAfford) {
      console.log("[v0] pipeline.website: insufficient credits, aborting", { projectId, userId: project.userId, required: scrapeCost })
      await recordCreditBlock(projectId, project.userId, { required: scrapeCost, action: "the website analysis", resume: "analysis" })
      await markPipelineFailure(
        projectId,
        "understand",
        "💳 Oops! Your credit card is doing cardio elsewhere. Need more credits to continue!",
        "Not enough credits for website analysis.",
      )
      return
    }

    await store.appendEvent(projectId, event("analyze", `🕷️ Releasing the web spiders... They're crawling through ${project.sourceUrl} looking for treasures!`))
    console.log("[v0] pipeline.website: step 1/3 crawlWebsite starting", { projectId })
    const evidence = await crawlWebsite(project.sourceUrl)
    console.log("[v0] pipeline.website: step 1/3 crawlWebsite done", {
      projectId,
      pages: evidence.pages.length,
      screenshots: evidence.screenshots.length,
    })
    await store.appendEvent(
      projectId,
      event("analyze", `✨ Jackpot! Found ${evidence.pages.length} pages and ${evidence.screenshots.length} screenshots. Our spiders are happy!`),
    )

    // Store screenshots and assets immediately so they appear in the UI
    // even if later analysis steps fail.
    const crawlAssets = [...new Set(evidence.pages.flatMap((p) => p.images))].slice(0, 40)
    await store.updateProject(projectId, {
      understanding: {
        ...(project.understanding as Record<string, unknown> ?? {}),
        sourceUrl: evidence.sourceUrl,
        screenshots: evidence.screenshots,
        assets: crawlAssets,
      } as import("@/lib/types/understanding").ProjectUnderstanding,
    })
    console.log("[v0] pipeline.website: stored crawl screenshots and assets", {
      projectId,
      screenshots: evidence.screenshots.length,
      assets: crawlAssets.length,
    })

    // A cached read is free: the founder already paid for those pages. A retry
    // after a plan failure must not be charged for the same crawl again.
    if (evidence.usage?.cached) {
      await store.appendEvent(projectId, event("analyze", "Using the copy Atai read recently — no new crawl charge."))
    } else {
      try {
        await chargeScrapeCredits(project.userId, projectId, pipelineMode)
        const modeLabel = pipelineMode === "heavy" ? "Heavy mode" : "Legacy"
        await store.appendEvent(projectId, event("analyze", `💰 Ka-ching! Charged ${scrapeCost} credits for the web crawl (${modeLabel}). Worth every penny!`))
      } catch (e) {
        console.log("[v0] pipeline.website: scrape credit charge failed", { projectId, message: (e as Error).message })
        logger.error("pipeline.scrape", "credit charge failed", { projectId, message: (e as Error).message })
        if (e instanceof AppError && e.code === "INSUFFICIENT_CREDITS") {
          await recordCreditBlock(projectId, project.userId, { required: scrapeCost, action: "the website analysis", resume: "analysis" })
        }
        await markPipelineFailure(
          projectId,
          "understand",
          "We couldn't take the crawl charge, so the AI analysis did not start. Your credits are unchanged.",
          "Website crawl charge failed.",
        )
        return
      }
    }

    await store.appendEvent(projectId, event("analyze", `🧠 Feeding everything to our AI... It's speed-reading like it's cramming for finals!`))
    console.log("[v0] pipeline.website: step 2/3 analyzeWebsite (generateText) starting", { projectId })
    const understanding = await analyzeWebsite(evidence, { engine: planningEngine, founderNotes })
    console.log("[v0] pipeline.website: step 2/3 analyzeWebsite done", { projectId })
    const attachmentContext = await getProjectAttachmentContext(projectId).catch(() => "")
    const founderContext = [founderNotes, attachmentContext].filter(Boolean).join("\n\n")
    if (founderContext) understanding.founderContext = founderContext
    await store.updateProject(projectId, { state: "analysis_complete", understanding })
    await captureArtifacts(projectId, [
      {
        kind: "understanding",
        stage: "understanding",
        label: "Website understanding",
        status: "ready",
        content: understanding,
        note: "What the AI understood from the crawled website — pages, flows, entities, and design system.",
      },
    ])
    await store.appendEvent(projectId, event("understand", "🎓 Aha! The AI just had its 'eureka' moment. We understand your website now!"))

    phase = "plan"
    await store.appendEvent(projectId, event("specify", `📝 Time to write the master plan... Think of this as your app's blueprint, but cooler!`))
    console.log("[v0] pipeline.website: step 3/3 generateSpecificationFromUnderstanding starting", { projectId, pipelineMode })
    // Charge before generating: an underfunded account must never receive a
    // plan it did not pay for. Refunded below if generation fails.
    const planGate = await chargePlanBeforeGeneration(projectId, project.userId, pipelineMode, planningEngine)
    if (!planGate.ok) return
    planCharge = planGate.charge
    const specification = await generateSpecificationFromUnderstanding(understanding, project.userId, projectId, pipelineMode, planningEngine)
    // Classify complexity for customer-facing tier pricing.
    specification.complexity = classifyComplexity(specification)
    const wasSanitized = (specification as Record<string, unknown>)._sanitized === true
    delete (specification as Record<string, unknown>)._sanitized
    console.log("[v0] pipeline.website: step 3/3 generateSpecificationFromUnderstanding done", { projectId, complexity: specification.complexity, sanitized: wasSanitized })
    await store.updateProject(projectId, {
      state: "plan_ready",
      specification,
      name: specification.title || project.name,
      error: undefined,
      pipelineRecovery: undefined,
      planningFailure: undefined,
      ...(wasSanitized ? { specSanitized: true } : {}),
    })
    await captureArtifacts(projectId, [
      {
        kind: "final_spec",
        stage: "final",
        label: "Final plan (stored)",
        status: "ready",
        content: specification,
        note: "This exact plan is what the plan sections and the build receive.",
      },
    ])
    if (wasSanitized) {
      await store.appendEvent(projectId, event("specify", "⚙️ Pro tip: We swapped some tech for Totalum SDK. Think of it as upgrading from a bicycle to a Tesla!", "warn"))
    }
    await store.appendEvent(projectId, event("specify", `🎯 Blueprint complete! Your app is classified as ${specification.complexity.toUpperCase()} tier. Review your plan and start the build when ready!`))

    if (planCharge) {
      const modeLabel = pipelineMode === "heavy" ? "Heavy mode" : "Legacy"
      await store.appendEvent(projectId, event("specify", `💸 Plan credits charged (${modeLabel}). Review your plan and refine it before starting the build.`))
    }

    await store.appendEvent(projectId, event("plan", `✨ Your app plan is ready! Taking you to the Collaborate page to review and refine before building.`))
    console.log("[v0] pipeline.website: analysis complete, plan_ready — awaiting founder review", { projectId })
    logger.info("pipeline.website", "analysis complete — plan_ready", { projectId })
  } catch (e) {
    console.log("[v0] pipeline.website: FAILED", {
      projectId,
      phase,
      message: (e as Error).message,
      stack: (e as Error).stack,
    })
    logger.error("pipeline.website", "analysis failed", { projectId, phase, message: (e as Error).message })
    if (planCharge) await refundPlanCredits(project.userId, projectId, planCharge)
    await captureFailureArtifact(projectId, e)
    const planningFailure = planningFailureFromError(e)
    // A site that actively blocks readers gets a specific, actionable message
    // instead of the generic "something went wrong" — the founder needs to
    // know retrying won't help and what to do instead.
    const crawlMessage = (e as Error)?.message ?? ""
    const isBlockedSite = phase === "understand" && !planningFailure && /could not read|block automated readers/i.test(crawlMessage)
    await markPipelineFailure(
      projectId,
      phase,
      phase === "plan"
        ? "😢 The plan couldn't be finished. Retry it and we'll keep what we already learned."
        : planningFailure
          ? "😢 The engine couldn't finish reading this website. Choose a different engine and retry — the pages are already saved."
          : isBlockedSite
            ? "🚧 This website blocks automated readers. Try a different page from the same site, or start with your idea and describe the site in the notes."
            : "😢 Oops! Something went wrong while getting to know your website. Try again?",
      phase === "plan"
        ? planningFailure
          ? "The planning engine couldn't finish your plan. Choose a different engine and retry — everything learned is kept."
          : "We couldn't finish your plan."
        : planningFailure
          ? "The reading engine couldn't finish this website. Choose a different engine and retry — the crawl is saved."
          : isBlockedSite
            ? "This website blocks automated readers. You can retry with a different URL, or switch to Idea mode and describe what you want to build."
            : "We couldn't finish analyzing this website.",
      planningFailure,
    )
  }
}

/** Runs specification generation for a scratch-mode project. */
export async function runScratchAnalysis(projectId: string, pipelineMode?: "legacy" | "heavy") {
  console.log("[v0] pipeline.scratch: start", { projectId, pipelineMode })
  const project = await store.getProject(projectId)
  if (!project || !project.idea) {
    console.log("[v0] pipeline.scratch: aborting, no project or idea", { projectId, hasProject: Boolean(project) })
    return
  }
  let planCharge: PlanCreditCharge | null = null
  try {
    await store.updateProject(projectId, { state: "analyzing" })
    await store.appendEvent(projectId, event("specify", "💡 Your idea is brilliant! Let's turn those brain waves into code..."))
    console.log("[v0] pipeline.scratch: state -> analyzing, calling generateSpecificationFromIdea", { projectId, pipelineMode })
    await store.appendEvent(projectId, event("specify", "🤖 AI is brainstorming... Imagine a room full of engineers, but faster!"))
    // Charge before generating: an underfunded account must never receive a
    // plan it did not pay for. Refunded below if generation fails.
    const planningEngine = await resolvePlanningEngine(project.userId)
    const planGate = await chargePlanBeforeGeneration(projectId, project.userId, pipelineMode, planningEngine)
    if (!planGate.ok) return
    planCharge = planGate.charge
    const specification = await generateSpecificationFromIdea(
      attachmentAwareIdea(project.idea, await getProjectAttachmentContext(projectId)),
      project.userId,
      projectId,
      pipelineMode,
      planningEngine,
    )
    // Classify complexity for customer-facing tier pricing.
    specification.complexity = classifyComplexity(specification)
    console.log("[v0] pipeline.scratch: generateSpecificationFromIdea done", { projectId, complexity: specification.complexity })
    const wasSanitized = (specification as Record<string, unknown>)._sanitized === true
    delete (specification as Record<string, unknown>)._sanitized
    await store.updateProject(projectId, {
      state: "plan_ready",
      specification,
      name: specification.title || project.name,
      error: undefined,
      pipelineRecovery: undefined,
      planningFailure: undefined,
      ...(wasSanitized ? { specSanitized: true } : {}),
    })
    await captureArtifacts(projectId, [
      {
        kind: "final_spec",
        stage: "final",
        label: "Final plan (stored)",
        status: "ready",
        content: specification,
        note: "This exact plan is what the plan sections and the build receive.",
      },
    ])
    if (wasSanitized) {
      await store.appendEvent(projectId, event("specify", "🔧 Heads up! We upgraded your tech stack to Totalum SDK. It's like swapping dial-up for fiber!", "warn"))
    }
    await store.appendEvent(projectId, event("specify", `🎨 Ta-da! Your app blueprint is ready. Complexity level: ${specification.complexity.toUpperCase()}. Review and refine it before building!`))

    if (planCharge) {
      const modeLabel = pipelineMode === "heavy" ? "Heavy mode" : "Legacy"
      await store.appendEvent(projectId, event("specify", `💳 Plan credits charged (${modeLabel}). Your app plan is ready — taking you there now.`))
    }

    await store.appendEvent(projectId, event("plan", "✨ Your app plan is ready! Taking you to the Collaborate page now."))
    console.log("[v0] pipeline.scratch: analysis complete, plan_ready — awaiting founder review", { projectId })
  } catch (e) {
    console.log("[v0] pipeline.scratch: FAILED", {
      projectId,
      message: (e as Error).message,
      stack: (e as Error).stack,
    })
    logger.error("pipeline.scratch", "failed", { projectId, message: (e as Error).message })
    if (planCharge) await refundPlanCredits(project.userId, projectId, planCharge)
    await captureFailureArtifact(projectId, e)
    const planningFailure = planningFailureFromError(e)
    await markPipelineFailure(
      projectId,
      "plan",
      "💔 The plan hit a snag. Your idea is safe — retry and we'll pick it up from here.",
      planningFailure
        ? "The planning engine couldn't finish your plan. Choose a different engine and retry — everything learned is kept."
        : "We couldn't generate a plan from your idea.",
      planningFailure,
    )
  }
}

/**
 * Deep crawl pipeline: crawls the ENTIRE site, then processes it based on pipeline mode.
 * 
 * Pipeline Modes:
 * - legacy: Uses original AI website analysis (included in the crawl cost)
 * - heavy: Runs the full 7-stage pipeline after the crawl
 * 
 * Charges the configured deep-crawl cost upfront for crawling.
 */
export async function runDeepCrawlAnalysis(projectId: string, pipelineMode?: "legacy" | "heavy") {
  console.log("[v0] pipeline.deepCrawl: start", { projectId, pipelineMode })
  const project = await store.getProject(projectId)
  if (!project || !project.sourceUrl) {
    console.log("[v0] pipeline.deepCrawl: aborting, no project or sourceUrl", { projectId })
    return
  }

  const mode = pipelineMode ?? "legacy"
  const deepCrawlCost = await getDeepCrawlCost(mode)

  let phase: "understand" | "plan" = "understand"
  let deepCrawlCharge: DeepCrawlCharge | null = null
  let planningEngine: PlanningEngineRef | undefined
  try {
    await store.updateProject(projectId, { state: "analyzing" })
    try {
      assertPublicHttpUrl(project.sourceUrl)
    } catch {
      await markPipelineFailure(projectId, "understand", "This source address is not public.", "The website address is not publicly reachable.")
      return
    }
    await store.appendEvent(projectId, event("analyze", `Deep crawling ${project.sourceUrl} — collecting entire site (${mode} mode)`))
    console.log("[v0] pipeline.deepCrawl: state -> analyzing", { projectId, sourceUrl: project.sourceUrl, mode, cost: deepCrawlCost })

    if (!isFirecrawlConfigured()) {
      await markPipelineFailure(projectId, "understand", "Firecrawl is not connected.", "Firecrawl is not configured.")
      return
    }

    // Check credits before crawling at the configured mode-specific cost.
    const canAfford = await hasSufficientCredits(project.userId, deepCrawlCost)
    if (!canAfford) {
      await recordCreditBlock(projectId, project.userId, { required: deepCrawlCost, action: "the full site crawl", resume: "analysis" })
      await markPipelineFailure(
        projectId,
        "understand",
        `Not enough credits for deep crawl (${deepCrawlCost} required).`,
        `Not enough credits for deep crawl (${deepCrawlCost} credits required).`,
      )
      return
    }

    // Charge credits upfront for deep crawl at the configured cost.
    try {
      deepCrawlCharge = await chargeDeepCrawlCredits(project.userId, projectId, mode)
      await store.appendEvent(projectId, event("analyze", `Deep crawl credits charged (${deepCrawlCost})`))
    } catch (e) {
      console.log("[v0] pipeline.deepCrawl: credit charge failed", { projectId, message: (e as Error).message })
      logger.error("pipeline.deepCrawl", "credit charge failed", { projectId, message: (e as Error).message })
      if (e instanceof AppError && e.code === "INSUFFICIENT_CREDITS") {
        await recordCreditBlock(projectId, project.userId, { required: deepCrawlCost, action: "the full site crawl", resume: "analysis" })
      }
      await markPipelineFailure(
        projectId,
        "understand",
        "We couldn't take the deep-crawl charge, so the crawl did not start. Your credits are unchanged.",
        "Deep crawl charge failed.",
      )
      return
    }

    // Deep crawl the entire site
    console.log("[v0] pipeline.deepCrawl: crawlWebsiteDeep starting", { projectId })
    const evidence = await crawlWebsiteDeep(project.sourceUrl, 50)
    console.log("[v0] pipeline.deepCrawl: crawlWebsiteDeep done", { projectId, pages: evidence.pages.length })
    if (evidence.usage?.cached) {
      // The cache served this read, so the upfront charge is returned.
      await refundDeepCrawlCredits(project.userId, projectId, deepCrawlCharge)
      deepCrawlCharge = null
      await store.appendEvent(projectId, event("analyze", "Using the copy Atai read recently — no new deep-crawl charge."))
    }
    await store.appendEvent(projectId, event("analyze", `Deep crawl complete — ${evidence.pages.length} pages collected`))

    // Convert crawled evidence into ProjectUnderstanding
    console.log("[v0] pipeline.deepCrawl: converting evidence to understanding", { projectId, mode })
    const attachmentContext = await getProjectAttachmentContext(projectId).catch(() => "")
    const founderContext = [websiteFounderNotes(project), attachmentContext].filter(Boolean).join("\n\n")
    const crawlAssets = [...new Set(evidence.pages.flatMap((p) => p.images))].slice(0, 80)
    const understanding: import("@/lib/types/understanding").ProjectUnderstanding = {
      sourceUrl: evidence.sourceUrl,
      screenshots: evidence.screenshots,
      assets: crawlAssets,
      pages: evidence.pages.map((p) => ({
        url: p.url,
        title: p.title,
        importance: "primary" as const,
      })),
      targetUsers: [],
      userRoles: [],
      components: [],
      dataEntities: [],
      userFlows: [],
      designSystem: { colors: [], typography: [], visualLanguage: `Deep crawl — ${evidence.pages.length} pages collected` },
      navigation: evidence.navigation,
      contentStructure: [],
      interactions: [],
      observedFunctionality: [],
      inferredFunctionality: [],
      suggestedFeatures: [],
      backendRequirements: [],
      authenticationRequirements: [],
      rawEvidenceReferences: [],
      confidenceNotes: `Deep crawl: ${evidence.pages.length} pages collected from ${evidence.sourceUrl}`,
      founderContext: founderContext || undefined,
    }

    await store.updateProject(projectId, { understanding })
    await captureArtifacts(projectId, [
      {
        kind: "understanding",
        stage: "understanding",
        label: "Deep-crawl understanding",
        status: "ready",
        content: understanding,
        note: `Built from a deep crawl of ${evidence.pages.length} page${evidence.pages.length === 1 ? "" : "s"}.`,
      },
    ])

    phase = "plan"
    planningEngine = await resolvePlanningEngine(project.userId)
    await store.updateProject(projectId, {
      planningBaseCost: await getPlanCost(mode),
      ...(planningEngine ? { planningEngine } : {}),
      planningFailure: undefined,
    })
    // Generate specification based on pipeline mode
    let specification: import("@/lib/types/specification").ApplicationSpecification

    if (mode === "heavy") {
      // Use the full 7-stage planning pipeline
      console.log("[v0] pipeline.deepCrawl: using heavy mode (7-stage pipeline)", { projectId })
      await store.appendEvent(projectId, event("analyze", "Starting AI planning pipeline (heavy mode)"))

      // Import and use the planning orchestrator
      const { PlanningOrchestrator } = await import("@/lib/planning/orchestrator")
      const orchestrator = new PlanningOrchestrator()

      try {
        const result = await orchestrator.executeWebsitePipeline(projectId, understanding, project.userId, mode, {
          engine: planningEngine,
        })
        specification = result.specification
        console.log("[v0] pipeline.deepCrawl: heavy mode pipeline complete", { projectId })
      } catch (pipelineError) {
        console.log("[v0] pipeline.deepCrawl: heavy mode pipeline failed", {
          projectId,
          error: pipelineError instanceof Error ? pipelineError.message : String(pipelineError)
        })
        throw pipelineError
      }
    } else {
      // Legacy mode: Use original AI website analysis
      console.log("[v0] pipeline.deepCrawl: using legacy mode (original AI analysis)", { projectId })
      await store.appendEvent(projectId, event("analyze", "Generating specification with AI analysis (legacy mode)"))

      specification = await generateSpecificationFromUnderstanding(
        understanding,
        project.userId,
        projectId,
        "legacy",
        planningEngine,
      )
      console.log("[v0] pipeline.deepCrawl: legacy AI analysis complete", { projectId })
    }

    // Classify complexity and store specification
    specification.complexity = classifyComplexity(specification)
    await store.updateProject(projectId, {
      state: "plan_ready",
      specification,
      name: specification.title || project.name,
      error: undefined,
      pipelineRecovery: undefined,
      planningFailure: undefined,
    })
    await captureArtifacts(projectId, [
      {
        kind: "final_spec",
        stage: "final",
        label: "Final plan (stored)",
        status: "ready",
        content: specification,
        note: "This exact plan is what the plan sections and the build receive.",
      },
    ])

    const modeLabel = mode === "heavy" ? "heavy mode pipeline" : "legacy AI analysis"
    await store.appendEvent(projectId, event("specify", `Plan ready (${modeLabel}) — ${specification.complexity} tier. Review and refine before building.`))
    await store.appendEvent(projectId, event("plan", "✨ Your app plan is ready! Taking you to the Collaborate page now."))
    console.log("[v0] pipeline.deepCrawl: plan_ready — awaiting founder review", { projectId, mode })
  } catch (e) {
    const errorMessage = e instanceof Error ? e.message : String(e)
    console.log("[v0] pipeline.deepCrawl: FAILED", { projectId, phase, message: errorMessage })
    logger.error("pipeline.deepCrawl", "failed", { projectId, phase, message: errorMessage })
    await captureFailureArtifact(projectId, e)
    // The crawl itself failed before it produced evidence; the founder should
    // not pay for pages that were never collected. A planning failure after a
    // successful crawl keeps the crawl charge and refunds only the plan.
    if (phase === "understand") await refundDeepCrawlCredits(project.userId, projectId, deepCrawlCharge)

    // Store the detailed error message so users can see what went wrong and how to fix it
    const planningFailure = phase === "plan" ? planningFailureFromError(e) : null
    await markPipelineFailure(
      projectId,
      phase,
      phase === "plan" ? `Plan failed: ${errorMessage}` : errorMessage,
      phase === "plan" && planningFailure
        ? "The planning engine couldn't finish your plan. Choose a different engine and retry — everything learned is kept."
        : errorMessage,
      planningFailure,
    )
  }
}
