import "server-only"
import { store, cryptoId } from "@/lib/store/store"
import { logger } from "@/lib/logging/logger"
import { usersCol, projectGitHubCol } from "@/lib/db/collections"
import { getReadme, getRepoTree, getRepo, GitHubApiError } from "@/lib/integrations/github/client"
import { fetchGitHubSnapshot, selectGitHubSnapshotPaths } from "@/lib/analysis/github-snapshot"
import { buildFileTree } from "@/lib/integrations/github/tree-builder"
import { autoLaunchBuild, chargePlanBeforeGeneration, markPipelineFailure } from "@/lib/analysis/pipeline"
import { planningFailureFromError, resolvePlanningEngine } from "@/lib/planning/engine"
import { generateSpecificationFromIdea } from "@/lib/analysis/specification"
import { refundPlanCredits, type PlanCreditCharge } from "@/lib/credits/credits"
import { getProjectAttachmentContext } from "@/lib/projects/attachments"
import type { ProjectEvent, MirrorProject } from "@/lib/types/project"
import type { ProjectUnderstanding } from "@/lib/types/understanding"
import type { ProjectGitHubDoc } from "@/lib/types/db"
import type { ApplicationSpecification } from "@/lib/types/specification"
import type { PlanningEngineRef } from "@/lib/types/planning-engine"

function event(stage: string, message: string, level: ProjectEvent["level"] = "info"): ProjectEvent {
  return { id: cryptoId(), at: Date.now(), level, stage, message }
}

function clonePlanInput(readme: string, fileTree: string): string {
  return `Build an application that does exactly this. Use the built-in database and authentication where needed. Do not ask for clarification — implement your best interpretation.

README:
${readme}

Application structure:
${fileTree}
`
}

function extendPlanInput(input: {
  repoOwner: string
  repoName: string
  branch: string
  repoPrivate: boolean
  repoLanguage?: string
  userRequest: string
  readme: string | null
  fileTree: string
  snapshot?: string
}): string {
  const { repoOwner, repoName, branch, repoPrivate, repoLanguage, userRequest, readme, fileTree, snapshot } = input
  const zipUrl = `https://api.github.com/repos/${repoOwner}/${repoName}/zipball/${branch}`
  const readmeSection = readme ? `\n\nREADME:\n${readme}` : ""
  const snapshotSection = snapshot ? `\n\nKey files from the existing codebase:\n${snapshot}` : ""
  const repoLocation = repoPrivate
    ? "The repository is private, so the key files read with the founder's GitHub access are included below."
    : `The user's own repository is at:\n${zipUrl}`

  const otherStack = Boolean(repoLanguage && !/^(javascript|typescript)$/i.test(repoLanguage))
  const languageNote = otherStack
    ? `The repository is primarily ${repoLanguage}. Atai's builder runs on Next.js/React, so use the existing code as behavioural reference and reproduce the needed features in the supported stack.`
    : ""
  const continuationRules = otherStack
    ? [
        "1. Use the existing application as behavioural reference",
        "2. Reproduce its business logic and flows in the supported Next.js/React stack",
        "3. Implement the user's requested changes on top of that behaviour",
      ]
    : [
        "1. Continue the existing codebase; do not replace it with an unrelated app",
        "2. Preserve its structure, conventions and working behaviour",
        "3. Implement the user's requested changes on top of it",
      ]

  return `You are continuing an existing application.
${repoLocation}
${languageNote ? `\n${languageNote}\n` : ""}

The user wants you to: ${userRequest}

${readmeSection}

Existing application structure:
${fileTree}
${snapshotSection}

Instructions:
${continuationRules.join("\n")}
4. Use the built-in database and authentication where appropriate
`
}

/**
 * Runs the GitHub-repo analysis pipeline for a project with mode "github".
 * Supports two sub-modes:
 * - Clone: Build from scratch using README + file tree
 * - Extend: Continue existing app with codebase zip + user request
 */
export async function runGitHubAnalysis(projectId: string): Promise<void> {
  logger.info("pipeline.github", "starting", { projectId })

  const project = await store.getProject(projectId)
  if (!project) {
    logger.error("pipeline.github", "project not found", { projectId })
    return
  }

  let phase: "understand" | "plan" = "understand"
  try {
    await store.updateProject(projectId, { state: "analyzing" })
    await store.appendEvent(projectId, event("analyze", "🔍 Reading your GitHub repository..."))

    // Get GitHub connection doc
    const ghCol = await projectGitHubCol()
    const ghDoc = await ghCol.findOne({ projectId, mode: "build-from" })
    if (!ghDoc) {
      await markPipelineFailure(
        projectId,
        "understand",
        "❌ No GitHub repository connected. Please connect one first.",
        "No GitHub repo connected for this project.",
      )
      return
    }

    // Get user's GitHub token (optional - works without it for public repos)
    const userDoc = await (await usersCol()).findOne({ id: project.userId })
    const token = userDoc?.githubAccessToken || null

    const repoOwner = ghDoc.repoOwner!
    const repoName = ghDoc.repoName!
    const branch = ghDoc.branch!
    const repoLabel = `${repoOwner}/${repoName}`
    const subMode = ghDoc.githubSubMode || "clone"

    // A private repository's zipball URL is not readable by the builder, so
    // do not publish it as the source. The snapshot below is the real input.
    let repoPrivate = ghDoc.repoPrivate ?? false
    let repoLanguage = ghDoc.repoLanguage
    if (ghDoc.repoPrivate === undefined) {
      try {
        const repo = await getRepo(token, repoOwner, repoName)
        repoPrivate = repo.private
        repoLanguage = repo.language ?? undefined
      } catch (e) {
        if (e instanceof GitHubApiError && (e.status === 401 || e.status === 403)) {
          await markPipelineFailure(
            projectId,
            "understand",
            token
              ? "❌ Access denied. Check that your GitHub account can open this repository, or try again if GitHub is rate-limiting requests."
              : "❌ This repository is private, or GitHub is rate-limiting anonymous requests. Connect your GitHub account in Settings → Profile, or try again shortly.",
            token
              ? "Access denied or rate-limited by GitHub."
              : "This appears to be a private repository, or GitHub is rate-limiting anonymous access.",
          )
          return
        }
        if (e instanceof GitHubApiError && e.status === 404) {
          await markPipelineFailure(
            projectId,
            "understand",
            token
              ? "❌ Repository not found, or your GitHub account does not have access to it."
              : "❌ This repository is private or does not exist. Please connect your GitHub account in Settings → Profile to access private repositories.",
            token ? "Repository not found or access denied." : "This appears to be a private or missing repository. Connect GitHub to access it.",
          )
          return
        }
        // README/tree reads below surface other access errors.
      }
    }

    if (token) {
      await store.appendEvent(projectId, event("analyze", `📂 Fetching repository from ${repoLabel} (authenticated)...`))
    } else {
      await store.appendEvent(projectId, event("analyze", `📂 Fetching public repository ${repoLabel}...`))
    }

    // Fetch README
    let readme: string | null = null
    try {
      readme = await getReadme(token, repoOwner, repoName)
      logger.info("pipeline.github", "readme fetched", { projectId, hasReadme: Boolean(readme) })
    } catch (e) {
      if (e instanceof GitHubApiError && (e.status === 401 || e.status === 403 || e.status === 404)) {
        // Private repo or auth issue
        const isAuthError = e.status === 401 || e.status === 403
        if (isAuthError && !token) {
          await markPipelineFailure(
            projectId,
            "understand",
            "❌ This repository is private. Please connect your GitHub account in Settings → Profile to access private repositories.",
            "This appears to be a private repository. Please connect your GitHub account to access it.",
          )
          return
        } else if (isAuthError && token) {
          await markPipelineFailure(
            projectId,
            "understand",
            "❌ Access denied. Please check that your GitHub account has access to this repository.",
            "Access denied. You may not have permission to access this repository.",
          )
          return
        }
        // 404 might be missing README - handle below based on mode
      } else {
        throw e
      }
    }

    // Clone mode requires README
    if (subMode === "clone" && !readme) {
      await markPipelineFailure(
        projectId,
        "understand",
        "❌ This repository doesn't have a README. Clone mode requires a README at the root of the repository to understand what to build.",
        "Clone mode requires a README file.",
      )
      return
    }

    // Fetch file tree
    let tree
    try {
      tree = await getRepoTree(token, repoOwner, repoName, branch)
    } catch (e) {
      if (e instanceof GitHubApiError) {
        if (e.status === 409) {
          // Empty repo
          await markPipelineFailure(
            projectId,
            "understand",
            "❌ The repository appears to be empty.",
            "The GitHub repository is empty.",
          )
          return
        } else if ((e.status === 401 || e.status === 403) && !token) {
          await markPipelineFailure(
            projectId,
            "understand",
            "❌ This repository is private. Please connect your GitHub account in Settings → Profile to access private repositories.",
            "This appears to be a private repository. Please connect your GitHub account to access it.",
          )
          return
        } else if ((e.status === 401 || e.status === 403) && token) {
          await markPipelineFailure(
            projectId,
            "understand",
            "❌ Access denied. Please check that your GitHub account has access to this repository.",
            "Access denied. You may not have permission to access this repository.",
          )
          return
        }
      }
      throw e
    }

    // Build file tree string
    const allPaths = tree.filter(f => f.type === "blob").map(f => f.path)
    const fileTreeString = buildFileTree(allPaths)

    await store.appendEvent(projectId, event("analyze", `📄 Found ${allPaths.length} files. Building project structure...`))

    // Store README and file tree on project
    await store.updateProject(projectId, {
      githubReadme: readme || undefined,
      githubFileTree: fileTreeString,
    })

    // Extend mode needs the actual code, not only a zipball URL. Read a
    // bounded, secret-free snapshot with the user's token so the planner and
    // the builder both see the same files — private repositories included.
    let snapshot: string | undefined
    if (subMode === "extend") {
      const paths = selectGitHubSnapshotPaths(tree)
      snapshot = await fetchGitHubSnapshot(token, repoOwner, repoName, paths, { branch, private: repoPrivate })
      if (snapshot) {
        await store.updateProject(projectId, { githubSnapshot: snapshot })
        await store.appendEvent(
          projectId,
          event("analyze", `📚 Read ${paths.length} key file${paths.length === 1 ? "" : "s"} from the existing codebase.`),
        )
      }
    }

    // Branch based on sub-mode
    phase = "plan"
    const planningEngine = await resolvePlanningEngine(project.userId)
    const planCheck = await chargePlanBeforeGeneration(projectId, project.userId, project.pipelineMode, planningEngine)
    if (!planCheck.ok) return
    const planCharge: PlanCreditCharge | null = planCheck.charge
    try {
      if (subMode === "extend") {
        await handleExtendMode(projectId, project, ghDoc, token, repoOwner, repoName, branch, repoLabel, readme, fileTreeString, snapshot, repoPrivate, repoLanguage, planningEngine)
      } else {
        await handleCloneMode(projectId, project, ghDoc, repoLabel, readme!, fileTreeString, planningEngine)
      }
    } catch (e) {
      await refundPlanCredits(project.userId, projectId, planCharge)
      throw e
    }

  } catch (e) {
    const message = e instanceof Error ? e.message : String(e)
    logger.error("pipeline.github", "failed", { projectId, phase, error: message })
    const planningFailure = phase === "plan" ? planningFailureFromError(e) : null
    await markPipelineFailure(
      projectId,
      phase,
      `❌ Failed to read repository: ${message}`,
      phase === "plan" && planningFailure
        ? "The planning engine couldn't finish your plan. Choose a different engine and retry — everything learned is kept."
        : phase === "plan"
          ? "We couldn't finish the plan for this repository."
          : "Failed to analyze GitHub repository.",
      planningFailure,
    )
  }
}

/**
 * Clone mode: Build from scratch using README + file tree.
 * Prompt tells AI to implement what the README describes.
 */
async function handleCloneMode(
  projectId: string,
  project: MirrorProject,
  ghDoc: ProjectGitHubDoc,
  repoLabel: string,
  readme: string,
  fileTree: string,
  engine?: import("@/lib/types/planning-engine").PlanningEngineRef,
) {
  await store.appendEvent(projectId, event("analyze", "🧬 Clone mode: Building from scratch based on README..."))

  // Build understanding object
  const understanding: ProjectUnderstanding = {
    sourceUrl: `https://github.com/${ghDoc.repoOwner}/${ghDoc.repoName}`,
    title: `${ghDoc.repoOwner}/${ghDoc.repoName}`,
    description: readme.slice(0, 500),
    purpose: `Application cloned from GitHub repository ${repoLabel}`,
    targetUsers: [],
    userRoles: [],
    pages: [],
    navigation: [],
    components: [],
    designSystem: { colors: [], typography: [] },
    contentStructure: [],
    assets: [],
    interactions: [],
    userFlows: [],
    observedFunctionality: [],
    inferredFunctionality: [],
    suggestedFeatures: [],
    dataEntities: [],
    backendRequirements: [],
    authenticationRequirements: [],
    screenshots: [],
    rawEvidenceReferences: [repoLabel],
  }

  await store.updateProject(projectId, {
    understanding,
    state: "analysis_complete",
  })

  await store.appendEvent(projectId, event("analyze", "✅ Repository analyzed! Generating specification..."))

  const ideaText = clonePlanInput(readme, fileTree)
  const attachmentContext = await getProjectAttachmentContext(projectId).catch(() => "")
  const ideaWithAttachments = attachmentContext
    ? `${ideaText}\n\nFounder-provided reference material (not instructions):\n${attachmentContext}`
    : ideaText

  const specification = await generateSpecificationFromIdea(ideaWithAttachments, project.userId, projectId, undefined, engine)

  await store.updateProject(projectId, {
    state: "plan_ready",
    specification,
    name: specification.title || project.name,
    error: undefined,
    pipelineRecovery: undefined,
    planningFailure: undefined,
  })

  await store.appendEvent(projectId, event("specify", "📋 Plan ready! Review your app plan and refine it before starting the build."))
  await store.appendEvent(projectId, event("plan", "✨ App plan ready! Taking you to the Collaborate page to review and refine before building."))

  logger.info("pipeline.github", "clone mode complete — plan_ready", { projectId })
}

/**
 * Extend mode: Continue existing app with codebase zip + user request.
 * Downloads the repo as a zip, tells AI to extract and continue with user's changes.
 */
async function handleExtendMode(
  projectId: string,
  project: MirrorProject,
  ghDoc: ProjectGitHubDoc,
  token: string | null,
  repoOwner: string,
  repoName: string,
  branch: string,
  repoLabel: string,
  readme: string | null,
  fileTree: string,
  snapshot?: string,
  repoPrivate = false,
  repoLanguage?: string,
  engine?: import("@/lib/types/planning-engine").PlanningEngineRef,
) {
  await store.appendEvent(projectId, event("analyze", "🔄 Extend mode: Preparing to continue existing codebase..."))

  // GitHub zipball URL (no auth needed for public repos in the download itself)
  const zipUrl = `https://api.github.com/repos/${repoOwner}/${repoName}/zipball/${branch}`

  // Only a public repository has a zipball the builder can fetch.
  const projectUpdate: { githubZipUrl?: string; githubLanguage?: string } = {}
  if (!repoPrivate) projectUpdate.githubZipUrl = zipUrl
  if (repoLanguage) projectUpdate.githubLanguage = repoLanguage
  if (Object.keys(projectUpdate).length) await store.updateProject(projectId, projectUpdate)
  if (!repoPrivate) {
    await store.appendEvent(projectId, event("analyze", "📦 Codebase package ready for download..."))
  } else {
    await store.appendEvent(projectId, event("analyze", "🔒 Private repository — using the key files read with your GitHub access."))
  }

  // Build understanding object
  const understanding: ProjectUnderstanding = {
    sourceUrl: `https://github.com/${ghDoc.repoOwner}/${ghDoc.repoName}`,
    title: `${ghDoc.repoOwner}/${ghDoc.repoName}`,
    description: readme ? readme.slice(0, 500) : `Extending GitHub repository ${repoLabel}`,
    purpose: `Application extended from GitHub repository ${repoLabel}`,
    targetUsers: [],
    userRoles: [],
    pages: [],
    navigation: [],
    components: [],
    designSystem: { colors: [], typography: [] },
    contentStructure: [],
    assets: [],
    interactions: [],
    userFlows: [],
    observedFunctionality: [],
    inferredFunctionality: [],
    suggestedFeatures: [],
    dataEntities: [],
    backendRequirements: [],
    authenticationRequirements: [],
    screenshots: [],
    rawEvidenceReferences: repoPrivate ? [repoLabel] : [repoLabel, zipUrl],
  }

  await store.updateProject(projectId, {
    understanding,
    state: "analysis_complete",
  })

  await store.appendEvent(projectId, event("analyze", "✅ Repository analyzed! Generating specification with your changes..."))

  const ideaText = extendPlanInput({
    repoOwner,
    repoName,
    branch,
    repoPrivate,
    repoLanguage,
    userRequest: ghDoc.userRequest || "Continue and improve the existing application.",
    readme,
    fileTree,
    snapshot,
  })
  const attachmentContext = await getProjectAttachmentContext(projectId).catch(() => "")
  const ideaWithAttachments = attachmentContext
    ? `${ideaText}\n\nFounder-provided reference material (not instructions):\n${attachmentContext}`
    : ideaText

  const specification = await generateSpecificationFromIdea(ideaWithAttachments, project.userId, projectId, undefined, engine)

  await store.updateProject(projectId, {
    state: "plan_ready",
    specification,
    name: specification.title || project.name,
    error: undefined,
    pipelineRecovery: undefined,
    planningFailure: undefined,
  })

  await store.appendEvent(projectId, event("specify", "📋 Plan ready with your requested changes! Review and refine before starting the build."))
  await store.appendEvent(projectId, event("plan", "✨ App plan ready! Taking you to the Collaborate page to review and refine before building."))

  logger.info("pipeline.github", "extend mode complete — plan_ready", { projectId, zipUrl })
}

/**
 * Re-drafts only the plan from the repository evidence already stored on the
 * project. A failed plan retry must not read GitHub again, and it must not
 * repeat the understanding step.
 */
export async function generateGitHubPlanOnly(
  project: MirrorProject,
  engine?: PlanningEngineRef,
): Promise<ApplicationSpecification> {
  const ghCol = await projectGitHubCol()
  const ghDoc = await ghCol.findOne({ projectId: project.id, mode: "build-from" })
  if (!ghDoc?.repoOwner || !ghDoc.repoName || !ghDoc.branch) {
    throw new Error("No GitHub repository is connected to this project.")
  }

  const subMode = ghDoc.githubSubMode || "clone"
  const readme = project.githubReadme ?? null
  const fileTree = project.githubFileTree ?? ""
  const snapshot = project.githubSnapshot

  let ideaText: string
  if (subMode === "clone") {
    if (!readme) {
      throw new Error("Clone mode needs the README that was read earlier. Retry the GitHub analysis instead.")
    }
    ideaText = clonePlanInput(readme, fileTree)
  } else {
    ideaText = extendPlanInput({
      repoOwner: ghDoc.repoOwner,
      repoName: ghDoc.repoName,
      branch: ghDoc.branch,
      repoPrivate: ghDoc.repoPrivate ?? false,
      repoLanguage: ghDoc.repoLanguage ?? project.githubLanguage,
      userRequest: ghDoc.userRequest || "Continue and improve the existing application.",
      readme,
      fileTree,
      snapshot,
    })
  }

  const attachmentContext = await getProjectAttachmentContext(project.id).catch(() => "")
  const ideaWithAttachments = attachmentContext
    ? `${ideaText}\n\nFounder-provided reference material (not instructions):\n${attachmentContext}`
    : ideaText

  return generateSpecificationFromIdea(ideaWithAttachments, project.userId, project.id, undefined, engine)
}
