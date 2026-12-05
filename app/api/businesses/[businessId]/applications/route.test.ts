import { beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  requireUser: vi.fn(),
  requireWorkspace: vi.fn(),
  requireBusinessAccess: vi.fn(),
  createApplication: vi.fn(),
  listApplications: vi.fn(),
  verifiedHostnameForBusiness: vi.fn(),
}))

vi.mock("@/lib/auth/session", () => ({ requireUser: mocks.requireUser }))
vi.mock("@/lib/business/http", () => ({
  requireWorkspace: mocks.requireWorkspace,
  actorOf: (user: { id: string }) => ({ kind: "user", id: user.id }),
}))
vi.mock("@/lib/business/applications", () => ({
  createApplication: mocks.createApplication,
  listApplications: mocks.listApplications,
}))
vi.mock("@/lib/business/access", () => ({
  requireBusinessAccess: mocks.requireBusinessAccess,
}))
vi.mock("@/lib/connected-business/anchor", () => ({
  verifiedHostnameForBusiness: mocks.verifiedHostnameForBusiness,
}))

import { POST } from "./route"

const params = Promise.resolve({ businessId: "biz_1" })

function request(body: unknown) {
  return new Request("http://localhost/api/businesses/biz_1/applications", {
    method: "POST",
    body: JSON.stringify(body),
  })
}

beforeEach(() => {
  vi.clearAllMocks()
  mocks.requireUser.mockResolvedValue({ id: "u1" })
  mocks.requireWorkspace.mockResolvedValue({})
  mocks.requireBusinessAccess.mockResolvedValue({ business: { id: "biz_1" }, member: { role: "owner" } })
})

describe("business applications route", () => {
  it("requires a proved domain before a subdomain can be added", async () => {
    mocks.verifiedHostnameForBusiness.mockResolvedValue(null)

    const response = await POST(request({ name: "Shop", kind: "storefront", url: "shop.example.com" }), { params })
    const body = await response.json()

    expect(response.status).toBe(422)
    expect(body.error.message).toContain("Prove the business's domain")
    expect(mocks.createApplication).not.toHaveBeenCalled()
  })

  it("passes the proved host as the same-site rule", async () => {
    mocks.verifiedHostnameForBusiness.mockResolvedValue("example.com")
    mocks.createApplication.mockResolvedValue({ id: "app_1" })

    const response = await POST(request({ name: "Shop", kind: "storefront", url: "shop.example.com" }), { params })

    expect(response.status).toBe(201)
    expect(mocks.createApplication).toHaveBeenCalledWith(
      expect.objectContaining({ businessId: "biz_1", sameSiteAs: "example.com" }),
    )
  })

  it("refuses sibling subdomains on a shared host", async () => {
    mocks.verifiedHostnameForBusiness.mockResolvedValue("myapp.vercel.app")

    const response = await POST(request({ name: "Shop", kind: "storefront", url: "shop.myapp.vercel.app" }), { params })

    expect(response.status).toBe(422)
    expect(mocks.createApplication).not.toHaveBeenCalled()
  })
})
