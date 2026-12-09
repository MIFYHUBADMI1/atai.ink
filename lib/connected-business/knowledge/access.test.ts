import { beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("server-only", () => ({}))

const mocks = vi.hoisted(() => ({
  resolveBusinessAnchor: vi.fn(),
  getProject: vi.fn(),
  authorizeKnowledgeBase: vi.fn(),
}))

vi.mock("@/lib/connected-business/anchor", () => ({
  resolveBusinessAnchor: mocks.resolveBusinessAnchor,
}))
vi.mock("@/lib/store/store", () => ({
  store: { getProject: mocks.getProject },
}))
vi.mock("@/lib/billing/entitlements/require", () => ({
  authorizeKnowledgeBase: mocks.authorizeKnowledgeBase,
  entitlementDenial: (check: unknown) => check ?? null,
}))

import { requireKnowledgeAccess } from "./access"

const actor = { kind: "user" as const, id: "member-1" }
const business = { id: "biz-1", ownerId: "owner-1", name: "Shop" }
const project = { id: "project-1", userId: "owner-1", name: "Shop" }

describe("knowledge access", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.resolveBusinessAnchor.mockResolvedValue({ businessId: "biz-1", business, projectId: "project-1" })
    mocks.getProject.mockResolvedValue(project)
    mocks.authorizeKnowledgeBase.mockResolvedValue(null)
  })

  it("authorises membership and the business owner's plan", async () => {
    const access = await requireKnowledgeAccess({ businessId: "biz-1", actor, permission: "business.read" })
    expect(access.ownerId).toBe("owner-1")
    expect(mocks.resolveBusinessAnchor).toHaveBeenCalledWith({
      businessId: "biz-1",
      actor,
      permission: "business.read",
    })
    expect(mocks.authorizeKnowledgeBase).toHaveBeenCalledWith("owner-1")
  })

  it("turns a plan denial into a 402 the page can explain", async () => {
    mocks.authorizeKnowledgeBase.mockResolvedValue({
      code: "KNOWLEDGE_BASE_UNAVAILABLE",
      message: "The business knowledge base requires Scale or higher.",
    })
    await expect(
      requireKnowledgeAccess({ businessId: "biz-1", actor, permission: "business.read" }),
    ).rejects.toMatchObject({ code: "KNOWLEDGE_BASE_UNAVAILABLE", status: 402 })
  })

  it("keeps a not-launched feature a 403, not a billing upsell", async () => {
    mocks.authorizeKnowledgeBase.mockResolvedValue({
      code: "KNOWLEDGE_BASE_NOT_LAUNCHED",
      message: "The business knowledge base is not available yet.",
    })
    await expect(
      requireKnowledgeAccess({ businessId: "biz-1", actor, permission: "business.read" }),
    ).rejects.toMatchObject({ code: "KNOWLEDGE_BASE_NOT_LAUNCHED", status: 403 })
  })

  it("refuses a business whose anchor project is missing", async () => {
    mocks.getProject.mockResolvedValue(null)
    await expect(
      requireKnowledgeAccess({ businessId: "biz-1", actor, permission: "business.read" }),
    ).rejects.toMatchObject({ code: "BUSINESS_NOT_MIGRATED" })
  })
})
