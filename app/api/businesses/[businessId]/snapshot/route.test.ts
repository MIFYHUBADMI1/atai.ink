import { beforeEach, describe, expect, it, vi } from "vitest"

const {
  requireUser,
  requireWorkspace,
  requireBusinessAccess,
  resolveBusinessAnchor,
  businessSections,
  builderDashboard,
  buildIntakeView,
  listProjectDomains,
  getProject,
} = vi.hoisted(() => ({
  requireUser: vi.fn(),
  requireWorkspace: vi.fn(),
  requireBusinessAccess: vi.fn(),
  resolveBusinessAnchor: vi.fn(),
  businessSections: vi.fn(),
  builderDashboard: vi.fn(),
  buildIntakeView: vi.fn(),
  listProjectDomains: vi.fn(),
  getProject: vi.fn(),
}))

vi.mock("@/lib/auth/session", () => ({ requireUser }))
vi.mock("@/lib/business/http", () => ({ requireWorkspace }))
vi.mock("@/lib/business/access", () => ({ requireBusinessAccess }))
vi.mock("@/lib/connected-business/anchor", () => ({ resolveBusinessAnchor }))
vi.mock("@/lib/connected-business/sections", () => ({ businessSections }))
vi.mock("@/lib/connected-business/builders/service", () => ({ builderDashboard }))
vi.mock("@/lib/existing-business/view", () => ({ buildIntakeView }))
vi.mock("@/lib/domain/service", () => ({ listProjectDomains }))
vi.mock("@/lib/store/store", () => ({ store: { getProject } }))

const { AppError } = await import("@/lib/errors")
const { GET } = await import("./route")

const params = { params: Promise.resolve({ businessId: "biz_1" }) }
const business = { id: "biz_1", name: "Acme", status: "active" }

beforeEach(() => {
  vi.clearAllMocks()
  requireUser.mockResolvedValue({ id: "member" })
  requireWorkspace.mockResolvedValue({ enabled: true })
  requireBusinessAccess.mockResolvedValue({ business, permissions: new Set(["business.read", "integrations.manage"]) })
  resolveBusinessAnchor.mockResolvedValue({ projectId: "p1" })
  businessSections.mockResolvedValue({ applications: [], archivedApplications: [], members: [] })
  getProject.mockResolvedValue({ id: "p1", intake: {} })
  listProjectDomains.mockResolvedValue([])
  buildIntakeView.mockReturnValue({ domains: [] })
  builderDashboard.mockResolvedValue({ priorities: [], connections: [], tasks: [] })
})

describe("GET /api/businesses/[businessId]/snapshot", () => {
  it("returns one authorised snapshot and hides the builder from a non-manager", async () => {
    requireBusinessAccess.mockResolvedValueOnce({ business, permissions: new Set(["business.read"]) })

    const response = await GET(new Request("http://localhost"), params)
    const body = await response.json()

    expect(response.status).toBe(200)
    expect(response.headers.get("cache-control")).toBe("private, no-store")
    expect(body.data.business.id).toBe("biz_1")
    expect(body.data.builder).toBeUndefined()
    expect(builderDashboard).not.toHaveBeenCalled()
  })

  it("returns the builder for a member who can manage integrations", async () => {
    requireBusinessAccess.mockResolvedValue({ business, permissions: new Set(["business.read", "integrations.manage"]) })

    const response = await GET(new Request("http://localhost?include=builder"), params)
    const body = await response.json()

    expect(response.status).toBe(200)
    expect(body.data.builder).toEqual({ priorities: [], connections: [], tasks: [] })
  })

  it("answers 404 for a non-member", async () => {
    requireBusinessAccess.mockRejectedValue(new AppError("NOT_FOUND", "Not found.", 404))

    const response = await GET(new Request("http://localhost"), params)

    expect(response.status).toBe(404)
  })
})
