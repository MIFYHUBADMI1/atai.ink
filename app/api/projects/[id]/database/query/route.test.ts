import { beforeEach, describe, expect, it, vi } from "vitest"

const h = vi.hoisted(() => ({
  user: vi.fn(),
  project: vi.fn(),
  query: vi.fn(),
  authorizeDatabase: vi.fn(),
  infrastructureDenial: vi.fn(),
  isTotalumConfigured: vi.fn(),
}))

vi.mock("@/lib/auth/session", () => ({ requireUser: h.user }))
vi.mock("@/lib/store/store", () => ({ store: { getProject: h.project } }))
vi.mock("@/lib/integrations/totalum/service", () => ({
  queryDatabase: h.query,
  isTotalumConfigured: h.isTotalumConfigured,
}))
vi.mock("@/lib/infrastructure/access", () => ({ infrastructureDenial: h.infrastructureDenial }))
vi.mock("@/lib/billing/entitlements/require", () => ({
  authorizeProvisionDatabase: h.authorizeDatabase,
  entitlementDenial: (check: { allowed?: boolean; code?: string; reason?: string } | null) =>
    check && !check.allowed ? { code: check.code, message: check.reason } : null,
}))

import { POST } from "./route"

const context = { params: Promise.resolve({ id: "p1" }) }
const request = () =>
  new Request("http://localhost/api/projects/p1/database/query", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ tableName: "orders" }),
  })

beforeEach(() => {
  vi.clearAllMocks()
  h.user.mockResolvedValue({ id: "u1" })
  h.project.mockResolvedValue({ id: "p1", userId: "u1", totalumProjectId: "tp_1" })
  h.query.mockResolvedValue({ rows: [] })
  h.authorizeDatabase.mockResolvedValue({ allowed: true })
  h.infrastructureDenial.mockReturnValue(null)
  h.isTotalumConfigured.mockReturnValue(true)
})

describe("POST /api/projects/[id]/database/query — entitlement", () => {
  it("refuses a plan without database access before calling the provider", async () => {
    h.authorizeDatabase.mockResolvedValueOnce({
      allowed: false,
      code: "EXPLORER_PLANNING_ONLY",
      reason: "Explorer is planning-only.",
    })

    const res = await POST(request(), context)

    expect(res.status).toBe(402)
    await expect(res.json()).resolves.toMatchObject({ error: { code: "EXPLORER_PLANNING_ONLY" } })
    expect(h.query).not.toHaveBeenCalled()
  })

  it("queries when the plan includes database access", async () => {
    const res = await POST(request(), context)

    expect(res.status).toBe(200)
    expect(h.authorizeDatabase).toHaveBeenCalledWith("u1")
    expect(h.query).toHaveBeenCalledWith("tp_1", "orders", undefined)
  })
})
