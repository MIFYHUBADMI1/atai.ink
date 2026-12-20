import { beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("server-only", () => ({}))

const mocks = vi.hoisted(() => ({
  getProject: vi.fn(),
  updateProject: vi.fn(),
  claimPipelineSlot: vi.fn(),
  appendEvent: vi.fn(),
  keepPipelineAlive: vi.fn(),
  generateGitHubPlanOnly: vi.fn(),
  runGitHubAnalysis: vi.fn(),
  runScratchAnalysis: vi.fn(),
  runWebsiteAnalysis: vi.fn(),
  runDeepCrawlAnalysis: vi.fn(),
  resolvePlanningEngine: vi.fn(),
  chargePlanBeforeGeneration: vi.fn(),
  markPipelineFailure: vi.fn(),
  refundPlanCredits: vi.fn(),
  generateSpecificationFromUnderstanding: vi.fn(),
  getProjectAttachmentContext: vi.fn(),
  classifyComplexity: vi.fn(),
  getPlanCost: vi.fn(),
  startProjectBuild: vi.fn(),
  startProjectDeploy: vi.fn(),
  isConnectedBusiness: vi.fn(() => false),
  websiteFounderNotes: vi.fn(() => ""),
}))

vi.mock("@/lib/store/store", () => ({
  cryptoId: vi.fn(() => "event-id"),
  store: {
    getProject: mocks.getProject,
    updateProject: mocks.updateProject,
    claimPipelineSlot: mocks.claimPipelineSlot,
    appendEvent: mocks.appendEvent,
  },
}))
vi.mock("@/lib/logging/logger", () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}))
vi.mock("@/lib/credits/credits", () => ({
  classifyComplexity: mocks.classifyComplexity,
  getPlanCost: mocks.getPlanCost,
  refundPlanCredits: mocks.refundPlanCredits,
}))
vi.mock("@/lib/projects/project-actions", () => ({
  startProjectBuild: mocks.startProjectBuild,
  startProjectDeploy: mocks.startProjectDeploy,
}))
vi.mock("@/lib/analysis/pipeline", () => ({
  chargePlanBeforeGeneration: mocks.chargePlanBeforeGeneration,
  markPipelineFailure: mocks.markPipelineFailure,
  runDeepCrawlAnalysis: mocks.runDeepCrawlAnalysis,
  runScratchAnalysis: mocks.runScratchAnalysis,
  runWebsiteAnalysis: mocks.runWebsiteAnalysis,
  websiteFounderNotes: mocks.websiteFounderNotes,
}))
vi.mock("@/lib/analysis/github-pipeline", () => ({
  generateGitHubPlanOnly: mocks.generateGitHubPlanOnly,
  runGitHubAnalysis: mocks.runGitHubAnalysis,
}))
vi.mock("@/lib/projects/pipeline-keepalive", () => ({
  keepPipelineAlive: mocks.keepPipelineAlive,
}))
vi.mock("@/lib/analysis/specification", () => ({
  generateSpecificationFromUnderstanding: mocks.generateSpecificationFromUnderstanding,
}))
vi.mock("@/lib/planning/engine", () => ({
  planningFailureFromError: vi.fn(() => null),
  resolvePlanningEngine: mocks.resolvePlanningEngine,
}))
vi.mock("@/lib/projects/attachments", () => ({
  getProjectAttachmentContext: mocks.getProjectAttachmentContext,
}))
vi.mock("@/lib/connected-business/guards", () => ({
  CONNECTED_BUSINESS_BUILD_BLOCKED: "Connected business",
  isConnectedBusiness: mocks.isConnectedBusiness,
}))

import { retryProjectStep } from "./pipeline-recovery"

const ENGINE = { tierId: "spark", tierName: "Spark", modelId: "vendor/spark", creditsPerMessage: 0 }
const PROJECT = {
  id: "p1",
  userId: "u1",
  name: "Imported app",
  mode: "github",
  state: "plan_failed",
  pipelineMode: "legacy",
  githubReadme: "# Billing",
  githubFileTree: "src/index.ts",
  githubSnapshot: "console.log('billing')",
  events: [],
  conversation: [],
}

describe("retryProjectStep", () => {
  beforeEach(() => {
    for (const fn of Object.values(mocks)) fn.mockReset()
    mocks.isConnectedBusiness.mockReturnValue(false)
    mocks.claimPipelineSlot.mockResolvedValue(true)
    mocks.updateProject.mockResolvedValue(undefined)
    mocks.appendEvent.mockResolvedValue(undefined)
    mocks.resolvePlanningEngine.mockResolvedValue(ENGINE)
    mocks.chargePlanBeforeGeneration.mockResolvedValue({
      ok: true,
      charge: { amount: 5, idempotencyKey: "plan_p1_1" },
    })
    mocks.generateGitHubPlanOnly.mockResolvedValue({ title: "Billing", complexity: "medium" })
    mocks.classifyComplexity.mockReturnValue("medium")
    mocks.getProjectAttachmentContext.mockResolvedValue("")
  })

  it("re-runs only the scratch plan, not a website analysis", async () => {
    const scratch = {
      ...PROJECT,
      mode: "scratch",
      githubReadme: undefined,
      githubFileTree: undefined,
      githubSnapshot: undefined,
    }
    let kept: Promise<void> | undefined
    mocks.keepPipelineAlive.mockImplementation((work: Promise<void>) => {
      kept = work
    })
    mocks.runScratchAnalysis.mockResolvedValue(undefined)
    mocks.getProject
      .mockResolvedValueOnce(scratch)
      .mockResolvedValueOnce(scratch)
      .mockResolvedValueOnce(scratch)
      .mockResolvedValueOnce(scratch)
      .mockResolvedValue({ ...scratch, state: "plan_ready" })

    const result = await retryProjectStep("p1")
    await kept

    expect(result).toMatchObject({ ok: true, retryType: "plan" })
    expect(mocks.runScratchAnalysis).toHaveBeenCalledWith("p1", "legacy")
    expect(mocks.runWebsiteAnalysis).not.toHaveBeenCalled()
    expect(mocks.runGitHubAnalysis).not.toHaveBeenCalled()
  })

  it("re-drafts a website plan from stored understanding without recrawling", async () => {
    const website = {
      ...PROJECT,
      mode: "website",
      githubReadme: undefined,
      githubFileTree: undefined,
      githubSnapshot: undefined,
      understanding: { sourceUrl: "https://example.com", title: "Example" },
    }
    let kept: Promise<void> | undefined
    mocks.keepPipelineAlive.mockImplementation((work: Promise<void>) => {
      kept = work
    })
    mocks.generateSpecificationFromUnderstanding.mockResolvedValue({ title: "Plan", complexity: "medium" })
    mocks.getProject
      .mockResolvedValueOnce(website)
      .mockResolvedValueOnce(website)
      .mockResolvedValueOnce(website)
      .mockResolvedValueOnce(website)
      .mockResolvedValue({ ...website, state: "plan_ready" })

    const result = await retryProjectStep("p1")
    await kept

    expect(result).toMatchObject({ ok: true, retryType: "plan" })
    expect(mocks.generateSpecificationFromUnderstanding).toHaveBeenCalled()
    expect(mocks.runWebsiteAnalysis).not.toHaveBeenCalled()
    expect(mocks.runDeepCrawlAnalysis).not.toHaveBeenCalled()
  })

  it("re-reads the website when the stored understanding is only the crawl shell", async () => {
    const partial = {
      ...PROJECT,
      mode: "website",
      state: "analysis_failed",
      githubReadme: undefined,
      githubFileTree: undefined,
      githubSnapshot: undefined,
      understanding: {
        sourceUrl: "https://example.com",
        screenshots: ["https://example.com/shot.png"],
        assets: ["https://example.com/logo.png"],
      },
    }
    let kept: Promise<void> | undefined
    mocks.keepPipelineAlive.mockImplementation((work: Promise<void>) => {
      kept = work
    })
    mocks.runWebsiteAnalysis.mockResolvedValue(undefined)
    mocks.getProject
      .mockResolvedValueOnce(partial)
      .mockResolvedValueOnce(partial)
      .mockResolvedValueOnce(partial)
      .mockResolvedValueOnce(partial)
      .mockResolvedValue({ ...partial, state: "analysis_complete" })

    const result = await retryProjectStep("p1")
    await kept

    expect(result).toMatchObject({ ok: true, retryType: "understand" })
    expect(mocks.runWebsiteAnalysis).toHaveBeenCalledWith("p1", "legacy")
    expect(mocks.generateSpecificationFromUnderstanding).not.toHaveBeenCalled()
  })

  it("re-drafts only the plan from stored GitHub evidence", async () => {
    let kept: Promise<void> | undefined
    mocks.keepPipelineAlive.mockImplementation((work: Promise<void>) => {
      kept = work
    })
    mocks.getProject
      .mockResolvedValueOnce(PROJECT)
      .mockResolvedValueOnce(PROJECT)
      .mockResolvedValueOnce(PROJECT)
      .mockResolvedValueOnce(PROJECT)
      .mockResolvedValue({ ...PROJECT, state: "plan_ready" })

    const result = await retryProjectStep("p1")
    await kept

    expect(result).toMatchObject({ ok: true, retryType: "plan" })
    expect(mocks.generateGitHubPlanOnly).toHaveBeenCalledWith(PROJECT, ENGINE)
    expect(mocks.runGitHubAnalysis).not.toHaveBeenCalled()
    expect(mocks.chargePlanBeforeGeneration).toHaveBeenCalledWith("p1", "u1", "legacy", ENGINE)
  })
})
