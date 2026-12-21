import { beforeEach, describe, expect, it, vi } from "vitest"
import { TotalumError } from "./errors"

vi.mock("server-only", () => ({}))

const mocks = vi.hoisted(() => ({
  totalumFetch: vi.fn(),
  isTotalumConfigured: vi.fn(() => true),
  acquire: vi.fn(),
  releaseProject: vi.fn(),
}))

vi.mock("./client", () => ({
  totalumFetch: mocks.totalumFetch,
  isTotalumConfigured: mocks.isTotalumConfigured,
}))
vi.mock("./admission", () => ({
  acquireTotalumAdmission: mocks.acquire,
  releaseTotalumAdmissionForProject: mocks.releaseProject,
}))
vi.mock("@/lib/logging/logger", () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}))

import { deployProject, launchProject, runAgent, stopAgent } from "./service"

const release = vi.fn()

beforeEach(() => {
  vi.resetAllMocks()
  release.mockResolvedValue(undefined)
  mocks.acquire.mockResolvedValue(release)
  mocks.releaseProject.mockResolvedValue(undefined)
  mocks.totalumFetch.mockResolvedValue({ projectId: "project-1" })
})

describe("launchProject", () => {
  it("sends the resolved tier and engine and keeps the prompt lease", async () => {
    await launchProject(
      { projectId: "project-1", prompt: "build it", tier: "normal", engineVersion: "v2" },
      { userId: "user-1", priority: true },
    )

    expect(mocks.acquire).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: "user-1",
        priority: true,
        kind: "launch",
        projectId: "project-1",
        holdForPrompt: true,
      }),
    )
    expect(mocks.totalumFetch).toHaveBeenCalledWith(
      "POST",
      "/projects/launch",
      { projectId: "project-1", prompt: "build it", tier: "normal", engineVersion: "v2" },
      60_000,
    )
    expect(release).not.toHaveBeenCalled()
  })

  it("retries once without engineVersion when Totalum refuses v2", async () => {
    mocks.totalumFetch
      .mockRejectedValueOnce(new TotalumError("ENGINE_V2_DISABLED", "no v2", 409))
      .mockResolvedValueOnce({ projectId: "project-1" })

    await launchProject(
      { projectId: "project-1", prompt: "build it", tier: "normal", engineVersion: "v2" },
      { userId: "user-1" },
    )

    expect(mocks.totalumFetch).toHaveBeenCalledTimes(2)
    expect(mocks.totalumFetch.mock.calls[0][2]).toMatchObject({ engineVersion: "v2", tier: "normal" })
    expect(mocks.totalumFetch.mock.calls[1][2]).not.toHaveProperty("engineVersion")
    expect(mocks.totalumFetch.mock.calls[1][2]).toMatchObject({ tier: "normal" })
  })

  it("releases the lease when the provider call fails", async () => {
    mocks.totalumFetch.mockRejectedValueOnce(new TotalumError("PROVIDER_UNREACHABLE", "down"))

    await expect(
      launchProject({ projectId: "project-1", prompt: "build it" }, { userId: "user-1" }),
    ).rejects.toThrow("down")

    expect(release).toHaveBeenCalledTimes(1)
  })

  it("keeps the lease when a launch times out, because the build may have started", async () => {
    mocks.totalumFetch.mockRejectedValueOnce(new TotalumError("SERVER_NOT_READY", "timeout"))

    await expect(
      launchProject({ projectId: "project-1", prompt: "build it" }, { userId: "user-1" }),
    ).rejects.toThrow("timeout")

    expect(release).not.toHaveBeenCalled()
  })

  it("releases the lease on a definite provider failure", async () => {
    mocks.totalumFetch.mockRejectedValueOnce(new TotalumError("SERVER_NOT_READY", "project is starting"))

    await expect(
      launchProject({ projectId: "project-1", prompt: "build it" }, { userId: "user-1" }),
    ).rejects.toThrow("project is starting")

    expect(release).toHaveBeenCalledTimes(1)
  })

  it("retries a transient launch failure once even for normal accounts", async () => {
    mocks.totalumFetch
      .mockRejectedValueOnce(new TotalumError("LAUNCH_PROJECT_ERROR", "temporary", 503, 0))
      .mockResolvedValueOnce({ projectId: "project-1" })

    await launchProject({ projectId: "project-1", prompt: "build it" }, { userId: "user-1", priority: false })

    expect(mocks.totalumFetch).toHaveBeenCalledTimes(2)
  })

  it("sends the first prompt when launch reports the agent did not start", async () => {
    mocks.totalumFetch
      .mockResolvedValueOnce({
        projectId: "project-1",
        agent: { started: false, message: "prompt not started" },
        warnings: [{ step: "agent", errorCode: "RATE_LIMITED", errorMessage: "busy" }],
      })
      .mockResolvedValueOnce({ status: "init", runId: "run-1" })

    const result = await launchProject(
      { projectId: "project-1", prompt: "build it", tier: "normal" },
      { userId: "user-1" },
    )

    expect(mocks.totalumFetch).toHaveBeenNthCalledWith(
      2,
      "POST",
      "/projects/project-1/agent/start",
      { prompt: "build it", tier: "normal" },
      60_000,
    )
    expect(result.agent).toMatchObject({ started: true, status: "init", runId: "run-1" })
    expect(release).not.toHaveBeenCalled()
  })

  it("treats AGENT_RUNNING as a started build rather than a launch failure", async () => {
    mocks.totalumFetch
      .mockResolvedValueOnce({ projectId: "project-1", agent: { started: false } })
      .mockRejectedValueOnce(new TotalumError("AGENT_RUNNING", "already running", 409))

    const result = await launchProject({ projectId: "project-1", prompt: "build it" }, { userId: "user-1" })

    expect(result.agent).toMatchObject({ started: true, status: "init" })
    expect(release).not.toHaveBeenCalled()
  })

  it("fails loudly and releases the lease when the first prompt cannot start", async () => {
    mocks.totalumFetch
      .mockResolvedValueOnce({ projectId: "project-1", agent: { started: false } })
      .mockRejectedValueOnce(new TotalumError("VCAAS_INSUFFICIENT_CREDITS", "no credits", 402))

    await expect(
      launchProject({ projectId: "project-1", prompt: "build it" }, { userId: "user-1" }),
    ).rejects.toMatchObject({ code: "AGENT_NOT_STARTED", projectId: "project-1" })

    expect(release).not.toHaveBeenCalled()
    expect(mocks.releaseProject).toHaveBeenCalledWith("project-1")
  })
})

describe("priority rate-limit retry", () => {
  it("retries once when Totalum asks for a short wait", async () => {
    mocks.totalumFetch
      .mockRejectedValueOnce(new TotalumError("RATE_LIMITED", "busy", 429, 0))
      .mockResolvedValueOnce({ projectId: "project-1" })

    await launchProject({ projectId: "project-1", prompt: "build it" }, { userId: "user-1", priority: true })

    expect(mocks.totalumFetch).toHaveBeenCalledTimes(2)
  })

  it("does not retry for a normal account", async () => {
    mocks.totalumFetch.mockRejectedValueOnce(new TotalumError("RATE_LIMITED", "busy", 429, 0))

    await expect(
      launchProject({ projectId: "project-1", prompt: "build it" }, { userId: "user-1", priority: false }),
    ).rejects.toThrow("busy")

    expect(mocks.totalumFetch).toHaveBeenCalledTimes(1)
  })

  it("does not hold the request open for a long Retry-After", async () => {
    mocks.totalumFetch.mockRejectedValueOnce(new TotalumError("RATE_LIMITED", "busy", 429, 10))

    await expect(
      launchProject({ projectId: "project-1", prompt: "build it" }, { userId: "user-1", priority: true }),
    ).rejects.toThrow("busy")

    expect(mocks.totalumFetch).toHaveBeenCalledTimes(1)
  })
})

describe("runAgent", () => {
  it("sends the edit tier and keeps the prompt lease", async () => {
    mocks.totalumFetch.mockResolvedValueOnce({ status: "queued" })

    await runAgent("project-1", "change the hero", { userId: "user-1", priority: true, tier: "cheap" })

    expect(mocks.acquire).toHaveBeenCalledWith(
      expect.objectContaining({ kind: "agent", projectId: "project-1", holdForPrompt: true }),
    )
    expect(mocks.totalumFetch).toHaveBeenCalledWith(
      "POST",
      "/projects/project-1/agent/start",
      { prompt: "change the hero", tier: "cheap" },
      60_000,
    )
    expect(release).not.toHaveBeenCalled()
  })
})

describe("deployProject", () => {
  it("does not hold a prompt lease for a publish call", async () => {
    mocks.totalumFetch.mockResolvedValueOnce({ status: "deploying" })

    await deployProject("project-1", { userId: "user-1", priority: true })

    expect(mocks.acquire).toHaveBeenCalledWith(
      expect.objectContaining({ kind: "deploy", holdForPrompt: false }),
    )
    expect(release).toHaveBeenCalledTimes(1)
  })
})

describe("stopAgent", () => {
  it("releases the project lease after a successful stop", async () => {
    mocks.totalumFetch.mockResolvedValueOnce({ message: "stopping" })

    await stopAgent("project-1")

    expect(mocks.releaseProject).toHaveBeenCalledWith("project-1")
  })

  it("keeps the lease when the stop request fails", async () => {
    mocks.totalumFetch.mockRejectedValueOnce(new TotalumError("PROVIDER_UNREACHABLE", "down"))

    await expect(stopAgent("project-1")).rejects.toThrow("down")

    expect(mocks.releaseProject).not.toHaveBeenCalled()
  })

  it("releases the lease when there was no process left to stop", async () => {
    mocks.totalumFetch.mockRejectedValueOnce(new TotalumError("NO_PROCESS_RUNNING", "nothing running"))

    await expect(stopAgent("project-1")).rejects.toThrow("nothing running")

    expect(mocks.releaseProject).toHaveBeenCalledWith("project-1")
  })
})
