import "server-only"

import { businessJourneyCost, buildIntakeRecord } from "@/lib/existing-business/intake"
import type { MirrorProject } from "@/lib/types/project"
import { getSeoAuditAffordability } from "./credits"

/**
 * The whole journey a founder is about to start: the reading, the first
 * assessment (including the chosen engine), the technical crawl and the AI
 * report. Reassessment is forced because Stage 01 always reads again, so the
 * quote must include the work that run will actually do.
 */
export async function getSeoJourneyAffordability(
  userId: string,
  project: MirrorProject,
): Promise<{
  steps: {
    readingCost: number
    assessmentCost: number
    engineCost: number
    crawlCost: number
    analysisCost: number
  }
  required: number
  available: number
  shortfall: number
  auditCost: number
}> {
  const intake = await businessJourneyCost(
    project,
    project.intake ?? buildIntakeRecord({}),
    userId,
    { reassessment: true },
  )
  const audit = await getSeoAuditAffordability(userId)
  const steps = {
    readingCost: intake.readCost,
    assessmentCost: intake.assessmentCost,
    engineCost: intake.engineCost,
    crawlCost: audit.crawlCost,
    analysisCost: audit.analysisCost,
  }
  const required = intake.required + audit.cost
  return {
    steps,
    required,
    available: audit.available,
    shortfall: Math.max(0, required - audit.available),
    auditCost: audit.cost,
  }
}
