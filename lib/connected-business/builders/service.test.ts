import { beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("@/lib/billing/entitlements/require", () => ({
  authorizeSpecialistTeam: vi.fn(async () => null),
  entitlementDenial: (check: unknown) => check ?? null,
}))


const state = vi.hoisted(() => ({
  connections: new Map(),
  tasks: new Map(),
  events: [],
  jobs: new Map(),
  dispatch: vi.fn(),
}))

vi.mock("@/lib/db/collections", () => {
  const collection = (map: Map<string, Record<string, unknown>>) => ({
    findOne: async (query: Record<string, unknown>) => {
      for (const doc of map.values()) {
        if (Object.entries(query).every(([key, value]) => doc[key] === value)) return { ...doc }
      }
      return null
    },
    insertOne: async (doc: Record<string, unknown>) => {
      map.set(String(doc.id), { ...doc })
      return { acknowledged: true }
    },
    findOneAndUpdate: async (
      query: Record<string, unknown>,
      update: { $set?: Record<string, unknown>; $inc?: Record<string, number> },
    ) => {
      for (const doc of map.values()) {
        if (!Object.entries(query).every(([key, value]) => {
          if (value && typeof value === "object" && "$lte" in value) return Number(doc[key]) <= Number((value as { $lte: number }).$lte)
          return doc[key] === value
        })) continue
        Object.assign(doc, update.$set ?? {})
        for (const [key, amount] of Object.entries(update.$inc ?? {})) doc[key] = Number(doc[key] ?? 0) + amount
        return { ...doc }
      }
      return null
    },
    updateMany: async (query: Record<string, unknown>, update: { $set?: Record<string, unknown> }) => {
      let modifiedCount = 0
      for (const doc of map.values()) {
        if (!Object.entries(query).every(([key, value]) => doc[key] === value)) continue
        Object.assign(doc, update.$set ?? {})
        modifiedCount += 1
      }
      return { acknowledged: true, modifiedCount }
    },
    updateOne: async (query: Record<string, unknown>, update: { $set?: Record<string, unknown>; $unset?: Record<string, unknown> }) => {
      for (const doc of map.values()) {
        if (!Object.entries(query).every(([key, value]) => doc[key] === value)) continue
        Object.assign(doc, update.$set ?? {})
        for (const key of Object.keys(update.$unset ?? {})) delete doc[key]
        return { acknowledged: true, modifiedCount: 1 }
      }
      return { acknowledged: true, modifiedCount: 0 }
    },
    deleteOne: async () => ({ deletedCount: 1 }),
    find: () => {
      const rows = [...map.values()]
      const afterSort = {
        toArray: async () => rows,
        limit: (count: number) => ({ toArray: async () => rows.slice(0, count) }),
      }
      return { sort: () => afterSort }
    },
  })
  return {
    builderConnectionsCol: async () => collection(state.connections),
    implementationTasksCol: async () => collection(state.tasks),
    implementationTaskEventsCol: async () => ({
      insertOne: async (doc: Record<string, unknown>) => {
        state.events.push(doc)
        return { acknowledged: true }
      },
    }),
    builderDispatchJobsCol: async () => collection(state.jobs),
  }
})

vi.mock("@/lib/billing/runtime-config", () => ({
  getBuilderCosts: vi.fn(async () => ({ promptCost: 0, taskCost: 0 })),
}))

vi.mock("@/lib/billing/credit-service", () => ({
  consumeCredits: vi.fn(async () => ({ success: true, subscriptionConsumed: 0, permanentConsumed: 0 })),
  reverseCredits: vi.fn(async () => ({ success: true })),
}))

vi.mock("@/lib/integrations/github/client", () => ({
  getRepo: vi.fn(async () => ({ owner: { login: "mira" }, default_branch: "main" })),
  listUserRepos: vi.fn(async () => []),
}))

vi.mock("@/lib/business/access", () => ({
  requireBusinessAccess: vi.fn(async () => ({
    business: { id: "biz_1", name: "Mira's Cakes", ownerId: "user_1", status: "active" },
    role: "owner",
  })),
}))

vi.mock("@/lib/auth/users", () => ({
  findUserById: vi.fn(async () => ({ id: "user_1", githubAccessToken: "gh-token", githubUsername: "mira" })),
}))

vi.mock("../anchor", () => ({
  resolveBusinessAnchorProject: vi.fn(async () => ({
    ownerId: "user_1",
    project: {
      id: "proj_1",
      name: "Mira's Cakes",
      userId: "user_1",
      intake: {
        displayName: "Mira's Cakes",
        description: "Custom cakes",
        targetCustomers: "Local families",
        objectives: ["increase_orders"],
        website: { url: "https://mira.example" },
        assessment: {
          result: {
            generatedAt: 1,
            evidence: { websiteAnalysed: true, pagesCrawled: 4, ownerDescription: true, domainVerified: true },
            understanding: "A bakery with a broken order flow.",
            currentPosition: "Strong product, weak checkout.",
            strengths: [],
            challenges: [],
            growthOpportunities: [],
            technicalOpportunities: [],
            marketingOpportunities: [],
            priorities: [
              {
                title: "Replace the PDF order form",
                explanation: "Customers cannot order on a phone.",
                whyItMatters: "Abandoned orders are lost revenue.",
                expectedOutcome: "A phone order can be submitted in two minutes.",
                priority: "immediate",
                ataiSection: "Growth",
                route: "/business/biz_1/growth",
                executableNow: true,
              },
            ],
            actionPlan: [{ horizon: "immediate", items: ["Replace the form"] }],
            openQuestions: [],
          },
        },
      },
    },
  })),
}))

vi.mock("./repository-context", () => ({
  readRepositoryContext: vi.fn(async () => null),
  repositoryContextText: vi.fn(() => undefined),
}))

vi.mock("./providers", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./providers")>()
  return {
    ...actual,
    dispatchToBuilder: state.dispatch,
    fetchBuilderTaskStatus: vi.fn(async () => null),
    sendCursorFollowUp: vi.fn(async () => ({})),
  }
})

import { findUserById } from "@/lib/auth/users"
import { requireBusinessAccess } from "@/lib/business/access"
import { getBuilderCosts } from "@/lib/billing/runtime-config"
import { consumeCredits } from "@/lib/billing/credit-service"
import {
  approveImplementationTask,
  builderDashboard,
  completeImplementationTask,
  connectBuilder,
  createImplementationTask,
  dispatchImplementationTask,
  processBuilderDispatchJobs,
} from "./service"

beforeEach(() => {
  vi.mocked(findUserById).mockResolvedValue({ id: "user_1", githubAccessToken: "gh-token", githubUsername: "mira" } as never)
  state.connections.clear()
  state.tasks.clear()
  state.events.length = 0
  state.jobs.clear()
  state.dispatch.mockReset()
  state.connections.set("bld_1", {
    id: "bld_1",
    businessId: "biz_1",
    provider: "github",
    status: "connected",
    connectionType: "github_oauth",
    capabilities: ["task_handoff", "issue_handoff", "repository"],
    repoOwner: "mira",
    repoName: "cakes",
    branch: "main",
    connectedBy: "user_1",
    createdAt: 1,
    updatedAt: 1,
  })
})

describe("GitHub readiness", () => {
  it("uses the GitHub account that connected the business, not only the viewer's token", async () => {
    vi.mocked(findUserById).mockImplementation(async (id) => (
      id === "user_2"
        ? { id, githubAccessToken: "gh-owner-token", githubUsername: "mira" } as never
        : { id } as never
    ))
    state.connections.set("bld_owner", {
      id: "bld_owner",
      businessId: "biz_1",
      provider: "github",
      status: "connected",
      connectionType: "github_oauth",
      capabilities: ["task_handoff", "issue_handoff", "repository"],
      repoOwner: "mira",
      repoName: "cakes",
      connectedBy: "user_2",
      githubOwnerId: "user_2",
      createdAt: 1,
      updatedAt: 1,
    })

    const dashboard = await builderDashboard({
      businessId: "biz_1",
      actor: { kind: "user", id: "user_1" },
    })

    expect(dashboard.githubConnected).toBe(true)
    expect(dashboard.githubUsername).toBe("mira")
  })

  it("connects a handoff provider with the GitHub account the business already has", async () => {
    vi.mocked(findUserById).mockImplementation(async (id) => (
      id === "user_2"
        ? { id, githubAccessToken: "gh-owner-token", githubUsername: "mira" } as never
        : { id } as never
    ))
    state.connections.set("bld_owner", {
      id: "bld_owner",
      businessId: "biz_1",
      provider: "github",
      status: "connected",
      connectionType: "github_oauth",
      capabilities: ["task_handoff", "issue_handoff", "repository"],
      repoOwner: "mira",
      repoName: "cakes",
      connectedBy: "user_2",
      githubOwnerId: "user_2",
      createdAt: 1,
      updatedAt: 1,
    })

    const connection = await connectBuilder({
      businessId: "biz_1",
      actor: { kind: "user", id: "user_1" },
      provider: "replit",
      repoOwner: "mira",
      repoName: "cakes",
      branch: "main",
    })

    expect(connection.provider).toBe("replit")
    const stored = [...state.connections.values()].find((item) => item.provider === "replit")
    expect(stored?.githubOwnerId).toBe("user_2")
  })
})

describe("implementation task lifecycle", () => {
  it("creates a task awaiting review, then approves and dispatches exactly once", async () => {
    const created = await createImplementationTask({
      businessId: "biz_1",
      connectionId: "bld_1",
      actor: { kind: "user", id: "user_1" },
    })
    expect(created.status).toBe("awaiting_review")
    expect(created.approvalStatus).toBe("pending")
    expect(created.title).toContain("Replace the PDF order form")

    const approved = await approveImplementationTask({
      businessId: "biz_1",
      taskId: created.id,
      actor: { kind: "user", id: "user_1" },
    })
    expect(approved.status).toBe("approved")

    state.dispatch.mockResolvedValue({
      kind: "handoff",
      externalId: "42",
      externalUrl: "https://github.com/mira/cakes/issues/42",
    })
    const queued = await dispatchImplementationTask({
      businessId: "biz_1",
      taskId: created.id,
      actor: { kind: "user", id: "user_1" },
    })
    expect(queued.status).toBe("dispatching")
    expect(state.dispatch).not.toHaveBeenCalled()

    const processed = await processBuilderDispatchJobs({ limit: 1 })
    expect(processed.completed).toBe(1)
    expect(state.dispatch).toHaveBeenCalledTimes(1)

    const again = await dispatchImplementationTask({
      businessId: "biz_1",
      taskId: created.id,
      actor: { kind: "user", id: "user_1" },
    })
    expect(again.status).toBe("dispatched")
    expect(again.dispatchKind).toBe("handoff")
    expect(again.externalTaskUrl).toContain("issues/42")
    expect(state.dispatch).toHaveBeenCalledTimes(1)
    expect(state.events.map((event) => event.eventType)).toEqual([
      "created",
      "approved",
      "dispatch_queued",
      "handed_off",
    ])
    expect(requireBusinessAccess).toHaveBeenCalledWith(
      expect.objectContaining({ businessId: "biz_1", permission: "integrations.manage" }),
    )
  })

  it("charges prompt generation and dispatch once each when configured", async () => {
    vi.mocked(getBuilderCosts).mockResolvedValueOnce({ promptCost: 10, taskCost: 25 })
    const created = await createImplementationTask({
      businessId: "biz_1",
      connectionId: "bld_1",
      actor: { kind: "user", id: "user_1" },
    })
    expect(consumeCredits).toHaveBeenCalledWith(expect.objectContaining({ amount: 10, idempotencyKey: `builder_prompt_${created.id}` }))

    vi.mocked(getBuilderCosts).mockResolvedValueOnce({ promptCost: 10, taskCost: 25 })
    await approveImplementationTask({ businessId: "biz_1", taskId: created.id, actor: { kind: "user", id: "user_1" } })
    await dispatchImplementationTask({ businessId: "biz_1", taskId: created.id, actor: { kind: "user", id: "user_1" } })
    expect(consumeCredits).toHaveBeenCalledWith(expect.objectContaining({ amount: 25, transactionType: "builder_task" }))
  })

  it("queues an approved task automatically when autopilot is on", async () => {
    state.connections.set("bld_1", {
      ...state.connections.get("bld_1"),
      autopilot: true,
    })
    const created = await createImplementationTask({
      businessId: "biz_1",
      connectionId: "bld_1",
      actor: { kind: "user", id: "user_1" },
    })
    const approved = await approveImplementationTask({
      businessId: "biz_1",
      taskId: created.id,
      actor: { kind: "user", id: "user_1" },
    })
    expect(approved.status).toBe("dispatching")
    expect(state.jobs.size).toBe(1)
    expect(state.dispatch).not.toHaveBeenCalled()
  })

  it("retries a failed provider call and fails the task only after the last attempt", async () => {
    const created = await createImplementationTask({
      businessId: "biz_1",
      connectionId: "bld_1",
      actor: { kind: "user", id: "user_1" },
    })
    await approveImplementationTask({ businessId: "biz_1", taskId: created.id, actor: { kind: "user", id: "user_1" } })
    await dispatchImplementationTask({ businessId: "biz_1", taskId: created.id, actor: { kind: "user", id: "user_1" } })
    state.dispatch.mockRejectedValue(new Error("provider unavailable"))

    const first = await processBuilderDispatchJobs({ limit: 1 })
    expect(first.failed).toBe(0)
    expect(state.tasks.get(created.id)?.status).toBe("dispatching")
    const job = [...state.jobs.values()][0]
    job.nextAttemptAt = 0

    const second = await processBuilderDispatchJobs({ limit: 1 })
    expect(second.failed).toBe(1)
    expect(state.tasks.get(created.id)?.status).toBe("failed")
    expect(state.events.some((event) => event.eventType === "dispatch_failed")).toBe(true)
  })

  it("completes a task only after the change review", async () => {
    const created = await createImplementationTask({
      businessId: "biz_1",
      connectionId: "bld_1",
      actor: { kind: "user", id: "user_1" },
    })
    await expect(
      completeImplementationTask({ businessId: "biz_1", taskId: created.id, actor: { kind: "user", id: "user_1" } }),
    ).rejects.toThrow("not waiting for a change review")

    state.tasks.set(created.id, { ...state.tasks.get(created.id), status: "awaiting_change_review" })
    const completed = await completeImplementationTask({
      businessId: "biz_1",
      taskId: created.id,
      actor: { kind: "user", id: "user_1" },
    })
    expect(completed.status).toBe("completed")
    expect(state.events.some((event) => event.eventType === "completed")).toBe(true)
  })

  it("will not dispatch a task that has not been approved", async () => {
    const created = await createImplementationTask({
      businessId: "biz_1",
      connectionId: "bld_1",
      actor: { kind: "user", id: "user_1" },
    })
    await expect(
      dispatchImplementationTask({
        businessId: "biz_1",
        taskId: created.id,
        actor: { kind: "user", id: "user_1" },
      }),
    ).rejects.toThrow("Approve this task")
    expect(state.dispatch).not.toHaveBeenCalled()
  })
})
