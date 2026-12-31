import { beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("server-only", () => ({}))

const { mockGetProject, mockUpdateOne, mockListDomains } = vi.hoisted(() => ({
  mockGetProject: vi.fn(),
  mockUpdateOne: vi.fn(),
  mockListDomains: vi.fn(),
}))

vi.mock("@/lib/store/store", () => ({ store: { getProject: mockGetProject } }))
vi.mock("@/lib/db/collections", () => ({
  projectsCol: vi.fn().mockResolvedValue({ updateOne: mockUpdateOne }),
}))
vi.mock("@/lib/domain/service", () => ({ listProjectDomains: mockListDomains }))
vi.mock("@/lib/logging/logger", () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}))

import { recordConnectionSeen, revokeConnection } from "./service"

function connectedProject(connection: Record<string, unknown>) {
  return { id: "proj_1", startingPoint: "existing_business", connection }
}

beforeEach(() => {
  mockGetProject.mockReset()
  mockUpdateOne.mockReset().mockResolvedValue({ modifiedCount: 1 })
  mockListDomains.mockReset().mockResolvedValue([{ status: "verified" }])
})

describe("reconnecting after a disconnect", () => {
  it("a fresh authenticated call clears the revocation and verifies", async () => {
    mockGetProject.mockResolvedValue(
      connectedProject({
        revokedAt: 1_000,
        revokedReason: "disconnected by the founder",
        status: "revoked",
      }),
    )

    const status = await recordConnectionSeen({ projectId: "proj_1", now: 2_000 })

    expect(status).toBe("verified")
    const update = mockUpdateOne.mock.calls[0][1]
    expect(update.$set["connection.status"]).toBe("verified")
    expect(update.$unset).toMatchObject({
      "connection.revokedAt": "",
      "connection.revokedReason": "",
    })
  })

  it("reconnects even while the touch throttle window is open", async () => {
    mockGetProject.mockResolvedValue(
      connectedProject({ revokedAt: 1_000, lastSeenAt: 1_999_000, status: "revoked" }),
    )

    const status = await recordConnectionSeen({ projectId: "proj_1", now: 2_000_000 })

    expect(status).toBe("verified")
    expect(mockUpdateOne).toHaveBeenCalledTimes(1)
  })

  it("disconnect withdraws the app-call proof so the step returns to pending", async () => {
    await revokeConnection("proj_1", "disconnected by the founder")

    const update = mockUpdateOne.mock.calls[0][1]
    expect(update.$set["connection.status"]).toBe("revoked")
    expect(update.$set["connection.seenCalls"]).toBe(0)
    expect(update.$unset).toMatchObject({
      "connection.firstSeenAt": "",
      "connection.lastSeenAt": "",
      "connection.verifiedAt": "",
    })
  })
})
