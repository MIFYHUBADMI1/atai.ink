import { beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("@/lib/business/access", () => ({ requireBusinessAccess: vi.fn() }))
vi.mock("@/lib/business/service", () => ({ createBusiness: vi.fn() }))
vi.mock("@/lib/business/applications", () => ({ createApplication: vi.fn() }))
vi.mock("@/lib/store/store", () => ({ store: { getProject: vi.fn() } }))

vi.mock("@/lib/db/collections", async () => {
  const { fakeCollection } = await import("@/lib/business/testing/fake-collections")
  const businesses = fakeCollection()
  const applications = fakeCollection()
  const projects = fakeCollection()
  const domains = fakeCollection()
  return {
    businessesCol: async () => businesses,
    connectedApplicationsCol: async () => applications,
    projectsCol: async () => projects,
    businessDomainsCol: async () => domains,
    __fakes: { businesses, applications, projects, domains },
  }
})

import * as db from "@/lib/db/collections"
import { createApplication } from "@/lib/business/applications"
import { userActor } from "@/lib/business/permissions"
import { ensurePrimaryApplication, verifiedHostnameForBusiness } from "./anchor"

interface Fakes {
  businesses: { docs: Record<string, unknown>[] }
  applications: { docs: Record<string, unknown>[] }
  projects: { docs: Record<string, unknown>[] }
  domains: { docs: Record<string, unknown>[] }
}

const fakes = (db as unknown as { __fakes: Fakes }).__fakes

beforeEach(() => {
  for (const collection of Object.values(fakes)) collection.docs.length = 0
  vi.clearAllMocks()
})

describe("verifiedHostnameForBusiness", () => {
  it("reads a claim stamped with the business", async () => {
    fakes.domains.docs.push({ id: "d1", businessId: "biz_1", hostname: "acme.com", verifiedAt: 1 })

    await expect(verifiedHostnameForBusiness("biz_1")).resolves.toBe("acme.com")
  })

  it("finds a verified claim on the anchor project when the business stamp is missing", async () => {
    fakes.businesses.docs.push({ id: "biz_1", legacyProjectId: "p1" })
    fakes.domains.docs.push({ id: "d1", projectId: "p1", hostname: "study.acme.com", verifiedAt: 1 })

    await expect(verifiedHostnameForBusiness("biz_1")).resolves.toBe("study.acme.com")
  })

  it("refuses to guess when the business has more than one anchor project", async () => {
    fakes.businesses.docs.push({ id: "biz_1", legacyProjectId: "p1" })
    fakes.projects.docs.push({ id: "p2", businessId: "biz_1" })
    fakes.domains.docs.push({ id: "d1", projectId: "p1", hostname: "acme.com", verifiedAt: 1 })

    await expect(verifiedHostnameForBusiness("biz_1")).resolves.toBeNull()
  })
})

describe("ensurePrimaryApplication", () => {
  it("creates the primary application from the project's website", async () => {
    vi.mocked(createApplication).mockResolvedValue({ id: "app_1" } as never)
    const project = { id: "p1", intake: { website: { url: "https://acme.com" } } } as never

    await ensurePrimaryApplication({
      businessId: "biz_1",
      actor: userActor("u1"),
      project,
      name: "Acme",
    })

    expect(createApplication).toHaveBeenCalledWith(
      expect.objectContaining({
        businessId: "biz_1",
        kind: "marketing_site",
        name: "Acme",
        url: "https://acme.com",
      }),
    )
  })

  it("falls back to the business's unreleased claim when the project has no address", async () => {
    vi.mocked(createApplication).mockResolvedValue({ id: "app_1" } as never)
    fakes.domains.docs.push({ id: "d1", businessId: "biz_1", hostname: "acme.com", createdAt: 1 })

    await ensurePrimaryApplication({
      businessId: "biz_1",
      actor: userActor("u1"),
      project: null,
      name: "Acme",
    })

    expect(createApplication).toHaveBeenCalledWith(
      expect.objectContaining({ url: "https://acme.com", kind: "marketing_site" }),
    )
  })

  it("finds a claim stamped only with the anchor project", async () => {
    vi.mocked(createApplication).mockResolvedValue({ id: "app_1" } as never)
    fakes.domains.docs.push({ id: "d1", projectId: "p1", hostname: "acme.com", createdAt: 1 })

    await ensurePrimaryApplication({
      businessId: "biz_1",
      actor: userActor("u1"),
      project: { id: "p1", intake: {} } as never,
      name: "Acme",
    })

    expect(createApplication).toHaveBeenCalledWith(
      expect.objectContaining({ url: "https://acme.com", kind: "marketing_site" }),
    )
  })

  it("does not create a second application when one already exists", async () => {
    fakes.applications.docs.push({ id: "app_1", businessId: "biz_1" })

    await ensurePrimaryApplication({
      businessId: "biz_1",
      actor: userActor("u1"),
      project: { id: "p1", intake: { website: { url: "https://acme.com" } } } as never,
      name: "Acme",
    })

    expect(createApplication).not.toHaveBeenCalled()
  })
})
