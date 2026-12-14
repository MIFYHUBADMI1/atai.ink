import { beforeEach, describe, expect, it, vi } from "vitest"

import { AppError } from "@/lib/errors"

vi.mock("next/server", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/server")>()),
  after: vi.fn(),
}))

const { requireUser, requireWorkspace, resolveBusinessAnchorProject, createAgent, getAgentsPageData } = vi.hoisted(
  () => ({
    requireUser: vi.fn(),
    requireWorkspace: vi.fn(),
    resolveBusinessAnchorProject: vi.fn(),
    createAgent: vi.fn(),
    getAgentsPageData: vi.fn(async () => ({ agents: [], projects: [], cost: 250 })),
  }),
)

vi.mock("@/lib/auth/session", () => ({ requireUser }))
vi.mock("@/lib/business/http", () => ({
  requireWorkspace,
  actorOf: (user: { id: string }) => ({ kind: "user", id: user.id }),
}))
vi.mock("@/lib/connected-business/anchor", () => ({ resolveBusinessAnchorProject }))
vi.mock("@/lib/agents/service", () => ({ createAgent, getAgentsPageData }))
vi.mock("@/lib/auth/rate-limit", () => ({ tryConsumeRateLimit: vi.fn(async () => ({ allowed: true })) }))

const { GET, POST } = await import("./route")

const params = { params: Promise.resolve({ businessId: "business_1" }) }

function post(body: unknown) {
  return new Request("http://localhost/api/businesses/business_1/agents", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  })
}

describe("business agents route", () => {
  beforeEach(() => {
    requireUser.mockReset()
    requireWorkspace.mockReset()
    resolveBusinessAnchorProject.mockReset()
    createAgent.mockReset()
    requireUser.mockResolvedValue({ id: "user_1" })
    requireWorkspace.mockResolvedValue(undefined)
    resolveBusinessAnchorProject.mockResolvedValue({ project: { id: "project_1" }, ownerId: "user_1" })
  })

  it("creates the agent for the owning account, never the acting member", async () => {
    createAgent.mockResolvedValue({ id: "agent_1", kind: "watch" })
    const response = await POST(post({ kind: "watch", schedule: "daily" }), params)
    expect(response.status).toBe(200)
    expect(resolveBusinessAnchorProject).toHaveBeenCalledWith(
      expect.objectContaining({ businessId: "business_1", permission: "business.manage" }),
    )
    expect(createAgent).toHaveBeenCalledWith(
      expect.objectContaining({ userId: "user_1", projectId: "project_1", kind: "watch", schedule: "daily" }),
    )
  })

  it("refuses a member without business.manage", async () => {
    resolveBusinessAnchorProject.mockRejectedValue(new AppError("FORBIDDEN", "Owners only.", 403))
    const response = await POST(post({ kind: "watch" }), params)
    expect(response.status).toBe(403)
    expect(createAgent).not.toHaveBeenCalled()
  })

  it("validates before creating", async () => {
    const response = await POST(post({ kind: "not_a_kind" }), params)
    expect(response.status).toBe(422)
    expect(createAgent).not.toHaveBeenCalled()
  })

  it("reads the team for a member and marks the owner as the manager", async () => {
    requireUser.mockResolvedValue({ id: "member_1" })
    const response = await GET(new Request("http://localhost/api/businesses/business_1/agents"), params)
    expect(response.status).toBe(200)
    expect(getAgentsPageData).toHaveBeenCalledWith("user_1", { projectId: "project_1" })
    const body = (await response.json()) as { data: { canManage: boolean } }
    expect(body.data.canManage).toBe(false)
  })
})
