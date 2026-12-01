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
import { verifiedHostnameForBusiness } from "./anchor"

interface Fakes {
  businesses: { docs: Record<string, unknown>[] }
  applications: { docs: Record<string, unknown>[] }
  projects: { docs: Record<string, unknown>[] }
  domains: { docs: Record<string, unknown>[] }
}

const fakes = (db as unknown as { __fakes: Fakes }).__fakes

beforeEach(() => {
  for (const collection of Object.values(fakes)) collection.docs.length = 0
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
