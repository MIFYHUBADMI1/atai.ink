import { beforeEach, describe, expect, it, vi } from "vitest"
import { TotalumError } from "@/lib/integrations/totalum/errors"

vi.mock("server-only", () => ({}))

const mocks = vi.hoisted(() => ({
  requireUser: vi.fn(),
  getProject: vi.fn(),
  touchBuildPoll: vi.fn(),
  listBuildRuns: vi.fn(),
  updateBuildRun: vi.fn(),
  updateProject: vi.fn(),
  appendEvent: vi.fn(),
  getAgentStatus: vi.fn(),
  getAgentProgress: vi.fn(),
  totalumGetProject: vi.fn(),
  runAgent: vi.fn(),
  releaseLease: vi.fn(),
  releaseReservation: vi.fn(),
  buildProfile: vi.fn(),
}))

vi.mock("@/lib/auth/session", () => ({ requireUser: mocks.requireUser }))
vi.mock("@/lib/store/store", () => ({
  store: {
    getProject: mocks.getProject,
    touchBuildPoll: mocks.touchBuildPoll,
    listBuildRuns: mocks.listBuildRuns,
    updateBuildRun: mocks.updateBuildRun,
    updateProject: mocks.updateProject,
    appendEvent: mocks.appendEvent,
  },
  cryptoId: () => "event-1",
}))
vi.mock("@/lib/credits/credits", () => ({ reconcileCredits: vi.fn() }))
vi.mock("@/lib/billing/entitlements/require", () => ({ releaseSubdomainSlot: vi.fn() }))
vi.mock("@/lib/billing/credit-service", () => ({ releaseReservation: mocks.releaseReservation }))
vi.mock("@/lib/referrals/referrals", () => ({ processMilestoneCheck: vi.fn() }))
vi.mock("@/lib/integrations/totalum/service", () => ({
  getAgentStatus: mocks.getAgentStatus,
  getAgentProgress: mocks.getAgentProgress,
  getProject: mocks.totalumGetProject,
  resolveDevelopmentUrl: vi.fn(),
  getDeploymentStatus: vi.fn(),
  getFullConversation: vi.fn(),
  isTotalumConfigured: vi.fn(() => false),
  runAgent: mocks.runAgent,
}))
vi.mock("@/lib/integrations/totalum/admission", () => ({
  releaseTotalumAdmissionForProject: mocks.releaseLease,
}))
vi.mock("@/lib/integrations/totalum/build-profile-server", () => ({
  totalumBuildProfileForUser: mocks.buildProfile,
}))
vi.mock("@/lib/db/collections", () => ({
  publishEventsCol: vi.fn(),
  projectGitHubCol: vi.fn(),
  usersCol: vi.fn(),
}))
vi.mock("@/lib/logging/logger", () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}))
vi.mock("@/lib/cache/single-flight", () => ({
  singleFlight: () => (fn: () => Promise<unknown>) => fn(),
}))
vi.mock("@/lib/screenshots/capture-app-preview", () => ({ captureAppPreview: vi.fn() }))
vi.mock("@/lib/integrations/github/push", () => ({ pushProjectToGitHub: vi.fn() }))
vi.mock("@/lib/server/keep-alive", () => ({ keepAlive: vi.fn() }))
vi.mock("@/lib/runtime/provisioning", () => ({
  ensureRuntimeProvisioned: vi.fn(),
  environmentForLifecycle: vi.fn(),
  RuntimeProvisioningError: class extends Error {},
}))
vi.mock("@/lib/agents/triggers", () => ({ notifyAgentEvent: vi.fn() }))

import { GET } from "./route"

const project = {
  id: "p1",
  userId: "u1",
  state: "building",
  totalumProjectId: "tum-1",
  lastPolledAt: Date.now(),
  events: [],
  conversation: [],
  specification: { title: "App" },
  understanding: {},
}

const params = { params: Promise.resolve({ id: "p1" }) }
const req = new Request("http://localhost/api/projects/p1/status")

beforeEach(() => {
  vi.resetAllMocks()
  mocks.requireUser.mockResolvedValue({ id: "u1" })
  mocks.getProject.mockResolvedValue(project)
  mocks.listBuildRuns.mockResolvedValue([
    { id: "run-1", prompt: "the complete plan", totalumProjectId: "tum-1", status: "running", creditsReserved: 1_000 },
  ])
  mocks.getAgentStatus.mockResolvedValue({ status: "idle" })
  mocks.runAgent.mockResolvedValue({ status: "init" })
  mocks.releaseReservation.mockResolvedValue(true)
  mocks.buildProfile.mockResolvedValue({
    tier: "normal",
    engineVersion: "default",
    computePriority: false,
    planId: "explorer",
    reason: "test",
  })
})

describe("GET /api/projects/[id]/status — idle provider project", () => {
  it("sends the stored plan to an idle agent instead of reporting an empty build", async () => {
    const res = await GET(req, params)
    const body = await res.json() as { data: { state: string } }

    expect(res.status).toBe(200)
    expect(body.data.state).toBe("building")
    expect(mocks.runAgent).toHaveBeenCalledWith(
      "tum-1",
      "the complete plan",
      expect.objectContaining({ userId: "u1", tier: "normal" }),
    )
    expect(mocks.updateProject).not.toHaveBeenCalled()
    expect(mocks.releaseReservation).not.toHaveBeenCalled()
  })

  it("fails the build and refunds when the idle agent still cannot start", async () => {
    mocks.runAgent.mockRejectedValueOnce(new TotalumError("PROJECT_CREDIT_LIMIT_REACHED", "limit reached", 403))

    const res = await GET(req, params)
    const body = await res.json() as { data: { state: string } }

    expect(body.data.state).toBe("build_failed")
    expect(mocks.releaseReservation).toHaveBeenCalledWith(
      expect.objectContaining({ userId: "u1", amount: 1_000, buildId: "run-1" }),
    )
    expect(mocks.updateBuildRun).toHaveBeenCalledWith("run-1", expect.objectContaining({ status: "failed" }))
    expect(mocks.updateProject).toHaveBeenCalledWith("p1", expect.objectContaining({ state: "build_failed" }))
  })

  it("fails the build when no stored prompt exists to send", async () => {
    mocks.listBuildRuns.mockResolvedValueOnce([])

    const res = await GET(req, params)
    const body = await res.json() as { data: { state: string } }

    expect(body.data.state).toBe("build_failed")
    expect(mocks.runAgent).not.toHaveBeenCalled()
    expect(mocks.updateProject).toHaveBeenCalledWith("p1", expect.objectContaining({ state: "build_failed" }))
  })
})
