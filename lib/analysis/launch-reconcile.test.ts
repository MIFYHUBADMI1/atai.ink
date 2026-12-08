import { beforeEach, describe, expect, it, vi } from "vitest"
import { AppError } from "@/lib/errors"
import { TotalumError } from "@/lib/integrations/totalum/errors"

const mocks = vi.hoisted(() => ({ isProjectIdAvailable: vi.fn() }))

vi.mock("server-only", () => ({}))
vi.mock("@/lib/integrations/totalum/service", () => ({
  isProjectIdAvailable: mocks.isProjectIdAvailable,
}))
vi.mock("@/lib/logging/logger", () => ({ logger: { warn: vi.fn() } }))

import { isLaunchTimeout } from "@/lib/integrations/totalum/errors"
import { reconcileAmbiguousLaunch } from "./launch-reconcile"

beforeEach(() => {
  vi.resetAllMocks()
})

describe("isLaunchTimeout", () => {
  it("is true only for our own timeout, not a provider starting-up reply", () => {
    expect(isLaunchTimeout(new TotalumError("SERVER_NOT_READY", "timeout"))).toBe(true)
    expect(isLaunchTimeout(new TotalumError("SERVER_NOT_READY", "project is starting"))).toBe(false)
    expect(isLaunchTimeout(new Error("timeout"))).toBe(false)
  })
})

describe("reconcileAmbiguousLaunch", () => {
  it("does not poll for an admission refusal or another local error", async () => {
    await expect(reconcileAmbiguousLaunch("p1", new AppError("RATE_LIMITED", "busy"))).resolves.toBeNull()
    await expect(reconcileAmbiguousLaunch("p1", new Error("local"))).resolves.toBeNull()
    expect(mocks.isProjectIdAvailable).not.toHaveBeenCalled()
  })

  it("does not poll for a definite provider rejection", async () => {
    await expect(
      reconcileAmbiguousLaunch("p1", new TotalumError("AGENT_RUNNING", "already running", 409)),
    ).resolves.toBeNull()
    expect(mocks.isProjectIdAvailable).not.toHaveBeenCalled()
  })

  it("treats an existing project as a successful launch", async () => {
    mocks.isProjectIdAvailable.mockResolvedValueOnce(false)
    await expect(
      reconcileAmbiguousLaunch("p1", new TotalumError("SERVER_NOT_READY", "timeout")),
    ).resolves.toEqual({ projectId: "p1" })
    expect(mocks.isProjectIdAvailable).toHaveBeenCalledTimes(1)
  })

  it("checks a launch error or an address conflict, because the project may exist", async () => {
    mocks.isProjectIdAvailable.mockResolvedValue(false)
    await expect(
      reconcileAmbiguousLaunch("p1", new TotalumError("LAUNCH_PROJECT_ERROR", "temporary", 503)),
    ).resolves.toEqual({ projectId: "p1" })
    mocks.isProjectIdAvailable.mockClear()
    mocks.isProjectIdAvailable.mockResolvedValue(false)
    await expect(
      reconcileAmbiguousLaunch("p1", new TotalumError("PROJECT_ALREADY_EXISTS", "exists", 409)),
    ).resolves.toEqual({ projectId: "p1" })
  })
})
