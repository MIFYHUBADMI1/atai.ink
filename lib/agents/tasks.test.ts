import { beforeEach, describe, expect, it, vi } from "vitest"

const { findOne, findOneAndUpdate, updateMany } = vi.hoisted(() => ({
  findOne: vi.fn(),
  findOneAndUpdate: vi.fn(),
  updateMany: vi.fn(),
}))

vi.mock("@/lib/db/collections", () => ({
  agentTasksCol: async () => ({ findOne, findOneAndUpdate, updateMany }),
  agentFindingsCol: async () => ({ updateMany }),
  growthTasksCol: async () => ({ findOne }),
}))
vi.mock("./activity", () => ({ recordActivity: vi.fn(async () => {}) }))
vi.mock("./triggers", () => ({ notifyAgentEvent: vi.fn(async () => {}) }))
vi.mock("@/lib/marketing/tasks/service", () => ({ createGrowthTask: vi.fn() }))

const { approveTask, expireStaleTaskProposals, normalizeTaskKey } = await import("./tasks")

function proposal(overrides: Record<string, unknown> = {}) {
  return {
    id: "agenttask_1",
    userId: "user_1",
    projectId: "project_1",
    title: "Fix checkout",
    detail: "Checkout drops the coupon.",
    kind: "growth_task",
    risk: "low",
    requiresApproval: true,
    status: "proposed",
    priority: "medium",
    assignedTo: "agent",
    sourceAgentId: "agent_1",
    sourceAgentKind: "brief",
    findingIds: [],
    dedupeKey: "fix checkout",
    approval: { requestedAt: 1, expiresAt: 2 },
    execution: { status: "idle", idempotencyKey: "agent_task_1" },
    createdAt: 1,
    updatedAt: 1,
    ...overrides,
  }
}

describe("agent task approvals", () => {
  beforeEach(() => {
    findOne.mockReset()
    findOneAndUpdate.mockReset()
    updateMany.mockReset()
  })

  it("refuses to approve a proposal past its window without writing", async () => {
    findOne.mockResolvedValue(proposal({ approval: { requestedAt: 1, expiresAt: Date.now() - 1_000 } }))
    await expect(approveTask("user_1", "agenttask_1")).rejects.toMatchObject({ status: 409 })
    expect(findOneAndUpdate).not.toHaveBeenCalled()
  })

  it("closes unanswered proposals in the sweep", async () => {
    updateMany.mockResolvedValue({ modifiedCount: 2 })
    await expect(expireStaleTaskProposals(1_000)).resolves.toBe(2)
    expect(updateMany).toHaveBeenCalledWith(
      {
        status: { $in: ["proposed", "awaiting_approval"] },
        "approval.expiresAt": { $lt: 1_000 },
      },
      expect.objectContaining({
        $set: expect.objectContaining({ status: "cancelled", "approval.note": "Expired before a decision." }),
      }),
    )
  })

  it("normalizes a task title for deduplication", () => {
    expect(normalizeTaskKey("  Fix: Checkout — now! ")).toBe("fix checkout now")
  })
})
