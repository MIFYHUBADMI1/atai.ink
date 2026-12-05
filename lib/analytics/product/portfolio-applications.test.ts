import { beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  listProjects: vi.fn(),
  listBusinessesForUser: vi.fn(),
}))

vi.mock("@/lib/store/store", () => ({ store: { listProjects: mocks.listProjects } }))
vi.mock("@/lib/business/service", () => ({ listBusinessesForUser: mocks.listBusinessesForUser }))

import { MAX_ANALYTICS_APPLICATIONS, listAnalyticsApplications } from "./portfolio-applications"

function project(id: string, overrides: Record<string, unknown> = {}) {
  return { id, name: id, ...overrides }
}

function business(id: string, overrides: Record<string, unknown> = {}) {
  return { id, name: id, ...overrides }
}

describe("listAnalyticsApplications", () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it("lists a connected business once, through its anchor, and a build project separately", async () => {
    mocks.listProjects.mockResolvedValue([
      project("anchor_1", { businessId: "biz_1" }),
      project("proj_1", { name: "Built app" }),
    ])
    mocks.listBusinessesForUser.mockResolvedValue([business("biz_1", { name: "Study" })])

    const result = await listAnalyticsApplications("u1")

    expect(result.applications).toEqual([
      {
        projectId: "anchor_1",
        name: "Study",
        kind: "business",
        href: "/business/biz_1/analytics",
        keysHref: "/business/biz_1/onboarding",
      },
      {
        projectId: "proj_1",
        name: "Built app",
        kind: "project",
        href: "/project/proj_1/market",
        keysHref: "/project/proj_1/runtime/keys",
      },
    ])
    expect(result.projectIds).toEqual(["anchor_1", "proj_1"])
    expect(result.truncated).toBe(false)
  })

  it("falls back to a business's legacy project id and never lists that project twice", async () => {
    mocks.listProjects.mockResolvedValue([project("legacy_1", { name: "Old anchor" })])
    mocks.listBusinessesForUser.mockResolvedValue([
      business("biz_1", { name: "Migrated", legacyProjectId: "legacy_1" }),
    ])

    const result = await listAnalyticsApplications("u1")

    expect(result.applications).toHaveLength(1)
    expect(result.applications[0]).toMatchObject({ projectId: "legacy_1", kind: "business", name: "Migrated" })
  })

  it("skips a business whose anchor project cannot be found rather than guessing", async () => {
    mocks.listProjects.mockResolvedValue([project("proj_1")])
    mocks.listBusinessesForUser.mockResolvedValue([business("biz_missing")])

    const result = await listAnalyticsApplications("u1")

    expect(result.applications.map((app) => app.projectId)).toEqual(["proj_1"])
  })

  it("survives a failed business read and still lists owned projects", async () => {
    mocks.listProjects.mockResolvedValue([project("proj_1")])
    mocks.listBusinessesForUser.mockRejectedValue(new Error("business store down"))

    const result = await listAnalyticsApplications("u1")

    expect(result.applications.map((app) => app.projectId)).toEqual(["proj_1"])
  })

  it("caps the table and reports the full count", async () => {
    const projects = Array.from({ length: MAX_ANALYTICS_APPLICATIONS + 3 }, (_, index) =>
      project(`proj_${index}`),
    )
    mocks.listProjects.mockResolvedValue(projects)
    mocks.listBusinessesForUser.mockResolvedValue([])

    const result = await listAnalyticsApplications("u1")

    expect(result.applications).toHaveLength(MAX_ANALYTICS_APPLICATIONS)
    expect(result.total).toBe(MAX_ANALYTICS_APPLICATIONS + 3)
    expect(result.truncated).toBe(true)
  })
})
