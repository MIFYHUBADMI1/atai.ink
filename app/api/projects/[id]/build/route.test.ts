import { beforeEach, describe, expect, it, vi } from "vitest"
import { TotalumError } from "@/lib/integrations/totalum/errors"

vi.mock("server-only", () => ({}))

const mocks = vi.hoisted(() => ({
  requireUser: vi.fn(),
  getProject: vi.fn(),
  updateProject: vi.fn(),
  claimBuildSlot: vi.fn(),
  createBuildRun: vi.fn(),
  updateBuildRun: vi.fn(),
  appendEvent: vi.fn(),
  checkRateLimit: vi.fn(),
  reserveCredits: vi.fn(),
  releaseReservation: vi.fn(),
  getAvailableCredits: vi.fn(),
  getTierCost: vi.fn(),
  classifyComplexity: vi.fn(),
  launchProject: vi.fn(),
  totalumGetProject: vi.fn(),
  runAgent: vi.fn(),
  isTotalumConfigured: vi.fn(),
  isProjectIdAvailable: vi.fn(),
  prepareRequestedProjectId: vi.fn(),
  authorizeProductionWork: vi.fn(),
  initializeProjectInfrastructure: vi.fn(),
  getInfrastructurePlan: vi.fn(),
  buildInitialBuildPrompt: vi.fn(),
  githubBuildContext: vi.fn(),
  infrastructureDenial: vi.fn(),
  holdLease: vi.fn(),
  releaseLease: vi.fn(),
}))

vi.mock("@/lib/auth/session", () => ({ requireUser: mocks.requireUser }))
vi.mock("@/lib/store/store", () => ({
  store: {
    getProject: mocks.getProject,
    updateProject: mocks.updateProject,
    claimBuildSlot: mocks.claimBuildSlot,
    createBuildRun: mocks.createBuildRun,
    updateBuildRun: mocks.updateBuildRun,
    appendEvent: mocks.appendEvent,
  },
  cryptoId: () => "run-1",
}))
vi.mock("@/lib/auth/rate-limit", () => ({ checkRateLimit: mocks.checkRateLimit }))
vi.mock("@/lib/billing/credit-service", () => ({
  reserveCredits: mocks.reserveCredits,
  releaseReservation: mocks.releaseReservation,
  getAvailableCredits: mocks.getAvailableCredits,
}))
vi.mock("@/lib/credits/credits", () => ({
  classifyComplexity: mocks.classifyComplexity,
  getTierCost: mocks.getTierCost,
}))
vi.mock("@/lib/integrations/totalum/service", () => ({
  launchProject: mocks.launchProject,
  getProject: mocks.totalumGetProject,
  runAgent: mocks.runAgent,
  isTotalumConfigured: mocks.isTotalumConfigured,
  isProjectIdAvailable: mocks.isProjectIdAvailable,
}))
vi.mock("@/lib/projects/project-actions", () => ({ prepareRequestedProjectId: mocks.prepareRequestedProjectId }))
vi.mock("@/lib/billing/entitlements/require", () => ({ authorizeProductionWork: mocks.authorizeProductionWork }))
vi.mock("@/lib/infrastructure/service", () => ({ initializeProjectInfrastructure: mocks.initializeProjectInfrastructure }))
vi.mock("@/lib/infrastructure/plans", () => ({ getInfrastructurePlan: mocks.getInfrastructurePlan }))
vi.mock("@/lib/analysis/prompt-builder", () => ({ buildInitialBuildPrompt: mocks.buildInitialBuildPrompt }))
vi.mock("@/lib/analysis/github-context", () => ({ githubBuildContext: mocks.githubBuildContext }))
vi.mock("@/lib/infrastructure/access", () => ({ infrastructureDenial: mocks.infrastructureDenial }))
vi.mock("@/lib/integrations/totalum/build-profile-server", () => ({
  totalumBuildProfileForUser: vi.fn(async () => ({
    tier: "normal",
    engineVersion: "default",
    computePriority: false,
    planId: "explorer",
    reason: "test",
  })),
}))
vi.mock("@/lib/integrations/totalum/admission", () => ({
  holdTotalumPromptLease: mocks.holdLease,
  releaseTotalumAdmissionForProject: mocks.releaseLease,
}))

import { POST } from "./route"

const project = {
  id: "p1",
  userId: "u1",
  state: "plan_ready",
  specification: { title: "App", complexity: "medium" },
  preferences: {},
  idea: "idea",
  understanding: {},
}
const params = { params: Promise.resolve({ id: "p1" }) }
const req = new Request("http://localhost/api/projects/p1/build", { method: "POST", body: "{}" })

beforeEach(() => {
  vi.clearAllMocks()
  mocks.requireUser.mockResolvedValue({ id: "u1" })
  mocks.getProject.mockResolvedValue(project)
  mocks.updateProject.mockResolvedValue(undefined)
  mocks.claimBuildSlot.mockResolvedValue(true)
  mocks.createBuildRun.mockResolvedValue(undefined)
  mocks.updateBuildRun.mockResolvedValue(undefined)
  mocks.appendEvent.mockResolvedValue(undefined)
  mocks.checkRateLimit.mockResolvedValue(undefined)
  mocks.getAvailableCredits.mockResolvedValue(5_000)
  mocks.getTierCost.mockResolvedValue(1_000)
  mocks.classifyComplexity.mockReturnValue("medium")
  mocks.isTotalumConfigured.mockReturnValue(true)
  mocks.prepareRequestedProjectId.mockResolvedValue({ ok: true, requestedProjectId: "my-app" })
  mocks.authorizeProductionWork.mockResolvedValue(null)
  mocks.getInfrastructurePlan.mockReturnValue({ totalumInfrastructureCredits: 5 })
  mocks.initializeProjectInfrastructure.mockResolvedValue({})
  mocks.buildInitialBuildPrompt.mockReturnValue("brief")
  mocks.githubBuildContext.mockReturnValue(undefined)
  mocks.infrastructureDenial.mockReturnValue(null)
  mocks.reserveCredits.mockResolvedValue(true)
  mocks.releaseReservation.mockResolvedValue(true)
  mocks.holdLease.mockResolvedValue(undefined)
  mocks.releaseLease.mockResolvedValue(undefined)
  mocks.totalumGetProject.mockResolvedValue({ agentProcessStatus: "idle" })
  mocks.runAgent.mockResolvedValue({ status: "init" })
})

describe("POST /api/projects/[id]/build — ambiguous launch", () => {
  it("keeps the build and reservation when Totalum already has the project", async () => {
    mocks.launchProject.mockRejectedValueOnce(new TotalumError("SERVER_NOT_READY", "timeout"))
    mocks.isProjectIdAvailable.mockResolvedValue(false)

    const res = await POST(req, params)

    expect(res.status).toBe(200)
    expect(mocks.isProjectIdAvailable).toHaveBeenCalledWith("my-app")
    expect(mocks.releaseReservation).not.toHaveBeenCalled()
    expect(mocks.updateBuildRun).toHaveBeenCalledWith("run-1", {
      status: "running",
      totalumProjectId: "my-app",
    })
    expect(mocks.updateProject).toHaveBeenCalledWith("p1", {
      state: "building",
      totalumProjectId: "my-app",
    })
    // The timeout already left the lease in place.
    expect(mocks.holdLease).not.toHaveBeenCalled()
  })

  it("refunds only after Totalum confirms the launch never landed", async () => {
    mocks.launchProject.mockRejectedValueOnce(new TotalumError("SERVER_NOT_READY", "timeout"))
    mocks.isProjectIdAvailable.mockResolvedValue(true)

    await POST(req, params)

    expect(mocks.isProjectIdAvailable).toHaveBeenCalledTimes(2)
    expect(mocks.releaseReservation).toHaveBeenCalledWith(
      expect.objectContaining({ amount: 1_000, buildId: "run-1", projectId: "p1" }),
    )
    expect(mocks.releaseLease).toHaveBeenCalledWith("my-app")
  })

  it("does not reconcile a definite rejection", async () => {
    mocks.launchProject.mockRejectedValueOnce(new TotalumError("RATE_LIMIT_EXCEEDED", "rate limited", 429))

    await POST(req, params)

    expect(mocks.isProjectIdAvailable).not.toHaveBeenCalled()
    expect(mocks.releaseReservation).toHaveBeenCalled()
    expect(mocks.releaseLease).toHaveBeenCalledWith("my-app")
    expect(mocks.holdLease).not.toHaveBeenCalled()
  })
})

describe("POST /api/projects/[id]/build — the plan reaches the agent", () => {
  it("keeps the created project and the reservation when its first prompt did not start", async () => {
    const error = new TotalumError("AGENT_NOT_STARTED", "project created but prompt failed", 502)
    error.projectId = "my-app"
    mocks.launchProject.mockRejectedValueOnce(error)

    const res = await POST(req, params)

    expect(res.status).toBe(200)
    expect(mocks.releaseReservation).not.toHaveBeenCalled()
    expect(mocks.updateBuildRun).toHaveBeenCalledWith("run-1", {
      status: "running",
      totalumProjectId: "my-app",
    })
    expect(mocks.updateProject).toHaveBeenCalledWith("p1", {
      state: "building",
      totalumProjectId: "my-app",
    })
    // The status poll owns the retry, so the route does not start a duplicate.
    expect(mocks.runAgent).not.toHaveBeenCalled()
  })

  it("sends the stored prompt to an existing idle provider project instead of relaunching", async () => {
    mocks.getProject.mockResolvedValueOnce({ ...project, totalumProjectId: "my-app" })
    mocks.totalumGetProject.mockResolvedValueOnce({ agentProcessStatus: "idle" })

    const res = await POST(req, params)

    expect(res.status).toBe(200)
    expect(mocks.launchProject).not.toHaveBeenCalled()
    expect(mocks.runAgent).toHaveBeenCalledWith("my-app", "brief", expect.objectContaining({ userId: "u1" }))
    expect(mocks.updateProject).toHaveBeenCalledWith("p1", {
      state: "building",
      totalumProjectId: "my-app",
    })
  })

  it("refuses a second first prompt when the provider project already has a run", async () => {
    mocks.getProject.mockResolvedValueOnce({ ...project, totalumProjectId: "my-app" })
    mocks.totalumGetProject.mockResolvedValueOnce({ agentProcessStatus: "init" })

    const res = await POST(req, params)

    expect(res.status).toBe(409)
    expect(mocks.launchProject).not.toHaveBeenCalled()
    expect(mocks.runAgent).not.toHaveBeenCalled()
    expect(mocks.releaseReservation).toHaveBeenCalled()
  })
})
