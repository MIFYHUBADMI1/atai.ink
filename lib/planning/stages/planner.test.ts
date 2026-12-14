import { beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("server-only", () => ({}))
vi.mock("ai", () => ({ generateText: vi.fn() }))
vi.mock("@/lib/logging/logger", () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}))
vi.mock("@/lib/planning/engine", () => ({
  classifyPlanningFailure: () => "provider_error",
}))

import { generateText } from "ai"
import { ModelRegistry } from "@/lib/planning/models/registry"
import type { IdeaUnderstanding } from "@/lib/types/idea-understanding"
import type { ResearchFindings } from "@/lib/types/research-findings"
import { PrimaryPlanner } from "./planner"

const engine = {
  tierId: "spark",
  tierName: "Spark",
  modelId: "founder/engine",
  creditsPerMessage: 0,
}

const understanding: IdeaUnderstanding = {
  purpose: "Task management application",
  description: "A web app for managing personal and team tasks",
  targetUsers: ["individuals"],
  userRoles: ["user"],
  coreFeatures: [{ name: "Task creation", confidence: "explicit" }],
  dataEntities: [{ name: "Task", fields: ["title"], confidence: "explicit" }],
  userFlows: [{ name: "Create Task", steps: ["Open form", "Submit"], confidence: "explicit" }],
  technicalRequirements: [],
  authenticationNeeds: { required: true, suggestedProviders: ["email"] },
  suggestedFeatures: [],
  createdAt: 1,
  modelUsed: "test/model",
}

const research: ResearchFindings = {
  missingFeatures: [],
  securityConcerns: [],
  uxGaps: [],
  technicalRisks: [],
  recommendations: [],
  completenessScore: 100,
  analyzedType: "idea",
  createdAt: 1,
  modelUsed: "test/model",
}

function planner() {
  const instance = new PrimaryPlanner(new ModelRegistry().useEngineModel(engine.modelId))
  instance.setEngine(engine)
  return instance
}

describe("PrimaryPlanner engine failures", () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it("makes one deliberate attempt and names the engine", async () => {
    vi.mocked(generateText).mockRejectedValue(new Error("model down"))

    await expect(planner().planApplication(understanding, research)).rejects.toMatchObject({
      engine,
      reason: "provider_error",
    })
    expect(generateText).toHaveBeenCalledTimes(1)
  })

  it("recovers a plan reply cut off after a complete field", async () => {
    vi.mocked(generateText).mockResolvedValue({
      text: '{"title":"SkillHire","applicationType":"web_app","description":"A local service app","purpose":"Book vetted pros","adminConsole":"Owner-only console",',
      usage: { totalTokens: 1 },
    } as never)

    const instance = planner()
    const spec = await instance.planApplication(understanding, research)

    expect(spec.title).toBe("SkillHire")
    expect(spec.adminConsole).toBe("Owner-only console")
    expect(instance.getLastParseStatus().recovered).toBe(true)
  })

  it("keeps every field from the SkillHire reply cut off inside adminConsole", async () => {
    vi.mocked(generateText).mockResolvedValue({
      text: '{"title":"SkillHire","applicationType":"web_app","description":"SkillHire turns skilled operators into bookable jobs.\\nCustomers book vetted pros.","purpose":"Make local services bookable.","targetUsers":["Homeowners","Small businesses"],"userRoles":["Customer","Operator"],"adminConsole":"Operators use /dashboard for their',
      usage: { totalTokens: 1 },
    } as never)

    const instance = planner()
    const spec = await instance.planApplication(understanding, research)

    expect(spec.title).toBe("SkillHire")
    expect(spec.description).toContain("bookable jobs.")
    expect(spec.targetUsers).toEqual(["Homeowners", "Small businesses"])
    expect(spec.userRoles).toEqual(["Customer", "Operator"])
    expect(spec.adminConsole).toContain("Operators use /dashboard for their")
    expect(instance.getLastParseStatus().recovered).toBe(true)
  })

  it("keeps a usable empty plan instead of retrying a malformed reply", async () => {
    vi.mocked(generateText).mockResolvedValue({ text: "not json", usage: { totalTokens: 1 } } as never)

    const instance = planner()
    const spec = await instance.planApplication(understanding, research)

    expect(spec.title).toBe("")
    expect(spec.description).toBe("")
    expect(instance.getLastParseStatus().recovered).toBe(true)
    expect(generateText).toHaveBeenCalledTimes(1)
  })
})
