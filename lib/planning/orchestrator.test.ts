import { beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("server-only", () => ({}))
vi.mock("@/lib/logging/logger", () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}))
vi.mock("@/lib/store/store", () => ({
  store: {
    updateProject: vi.fn(async () => undefined),
    appendEvent: vi.fn(async () => undefined),
  },
}))
vi.mock("@/lib/credits/credits", () => ({
  reserveCredits: vi.fn(async () => true),
  refundReservation: vi.fn(async () => undefined),
  getPlanCost: vi.fn(async () => 10),
  classifyComplexity: vi.fn(() => "simple"),
}))
vi.mock("@/lib/planning/engine", () => ({
  planCostForEngine: vi.fn(() => 10),
  resolvePlanningEngine: vi.fn(async () => ({
    tierId: "spark",
    tierName: "Spark",
    modelId: "founder/engine",
    creditsPerMessage: 0,
  })),
  planningFailureFromError: vi.fn(() => null),
}))
vi.mock("@/lib/planning/tracking/planning-run", () => ({
  PlanningRunTracker: class {
    startRun = vi.fn(async () => "run-1")
    completeStage = vi.fn(async () => undefined)
    recordStageStart = vi.fn()
    recordStageCompletion = vi.fn(async () => undefined)
    completeRun = vi.fn(async () => undefined)
    failRun = vi.fn(async () => undefined)
  },
}))
vi.mock("@/lib/projects/ai-artifacts", () => ({
  recordAIArtifacts: vi.fn(async () => undefined),
}))

import { store } from "@/lib/store/store"
import { emptyApplicationSpecification } from "@/lib/types/specification"
import { PlanningOrchestrator } from "./orchestrator"

describe("PlanningOrchestrator", () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it("stores a recovered plan when understanding, research, critique and validation do not complete", async () => {
    const orchestrator = new PlanningOrchestrator()
    const recovered = emptyApplicationSpecification()
    recovered.title = "SkillHire"

    Object.assign(orchestrator as never, {
      ideaService: {
        generateUnderstanding: vi.fn(async () => {
          throw new Error("understanding reply was not JSON")
        }),
      },
      researchAgent: {
        analyzeForGaps: vi.fn(async () => {
          throw new Error("research reply was not JSON")
        }),
      },
      planner: {
        setEngine: vi.fn(),
        planApplication: vi.fn(async () => recovered),
        getLastRawText: vi.fn(() => '{"title":"SkillHire","adminConsole":"cut'),
        getLastParseStatus: vi.fn(() => ({ recovered: true, droppedFields: [] })),
      },
      critic: {
        critique: vi.fn(async () => {
          throw new Error("critique reply was not JSON")
        }),
      },
      repairService: { repair: vi.fn(async () => recovered) },
      validator: {
        validate: vi.fn(() => ({
          valid: false,
          errors: [{ field: "$.coreFlows", message: "incomplete", severity: "critical" }],
        })),
      },
      sanitizer: {
        sanitize: vi.fn(() => ({ specification: recovered, sanitized: false, replacements: [] })),
      },
    })

    const result = await orchestrator.executeIdeaPipeline(
      "project-1",
      "An app that turns skilled operators into bookable jobs.",
      "user-1",
      "legacy",
      { skipPlanCharge: true },
    )

    expect(result.specification.title).toBe("SkillHire")
    expect(store.updateProject).toHaveBeenCalledWith(
      "project-1",
      expect.objectContaining({ state: "specification_ready", specification: expect.objectContaining({ title: "SkillHire" }) }),
    )
    expect(store.updateProject).not.toHaveBeenCalledWith(
      "project-1",
      expect.objectContaining({ state: "pending_plan" }),
    )
  })
})
