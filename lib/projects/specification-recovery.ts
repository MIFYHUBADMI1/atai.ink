import "server-only"

import { logger } from "@/lib/logging/logger"
import { store } from "@/lib/store/store"
import type { Project, ProjectState } from "@/lib/types/project"
import { specificationFromArtifacts } from "@/lib/types/specification"

const PRE_BUILD_STATES = new Set<ProjectState>([
  "created",
  "analyzing",
  "analysis_complete",
  "analysis_failed",
  "specification_ready",
  "pending_plan",
  "plan_failed",
])

/**
 * A plan can be captured as an artifact and still be missing from the project
 * row when an older run failed after the planner answered. Use the captured
 * plan instead of showing the founder an empty collaboration page.
 */
export async function recoverProjectSpecification(project: Project | null): Promise<Project | null> {
  if (!project || project.specification) return project

  const specification = specificationFromArtifacts(project.aiArtifacts)
  if (!specification) return project

  const state = PRE_BUILD_STATES.has(project.state) ? "plan_ready" : project.state
  try {
    await store.updateProject(project.id, { specification, state })
    logger.info("[specification-recovery] restored plan from captured artifacts", "Plan restored", {
      projectId: project.id,
      state,
    })
  } catch (error) {
    // The page can still render the recovered plan from memory; the next
    // request will try the write again.
    logger.warn("[specification-recovery] could not persist the recovered plan", "Plan recovery write failed", {
      projectId: project.id,
      error: error instanceof Error ? error.message : String(error),
    })
  }

  return { ...project, specification, state }
}
