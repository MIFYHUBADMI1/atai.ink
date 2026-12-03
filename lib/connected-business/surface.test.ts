import { describe, expect, it } from "vitest"
import {
  businessBase,
  businessBaseRef,
  leaksBuildSurface,
  projectBase,
  projectBaseRef,
  workspaceBase,
  workspaceModeOf,
} from "./surface"

const BUSINESS_PAGES = [
  "overview",
  "applications",
  "growth",
  "growth/studio",
  "growth/seo",
  "plan",
  "money",
  "settings",
] as const

describe("two surfaces, one rule", () => {
  it("routes every business page under /business/<id>", () => {
    const base = businessBase("biz_1")
    for (const page of BUSINESS_PAGES) {
      const href = base.href(page)
      expect(href.startsWith("/business/biz_1")).toBe(true)
      expect(href.startsWith("/project/")).toBe(false)
    }
  })

  it("resolves collaborate to the business plan, never a project", () => {
    expect(businessBase("biz_1").href("collaborate")).toBe("/business/biz_1/plan")
  })

  it("sends the SEO audit to the page that renders it", () => {
    expect(businessBase("biz_1").href("growth/seo")).toBe("/business/biz_1/seo-conversion-audit")
    expect(businessBase("biz_1").segment("market/seo")).toBe("/business/biz_1/seo-conversion-audit")
  })

  it("refuses a build-only segment on the operate surface", () => {
    const base = businessBase("biz_1")
    for (const target of ["source", "database", "deploy", "runtime", "collaborate", "hosting"]) {
      expect(base.segment(target)).toBe("/business/biz_1/onboarding")
    }
    expect(base.segment("market")).toBe("/business/biz_1/market")
  })

  it("keeps the build surface on project routes", () => {
    const base = projectBase("p1")
    expect(base.href("growth")).toBe("/project/p1/market")
    expect(base.href("collaborate")).toBe("/project/p1/collaborate")
    expect(base.href("money")).toBe("/project/p1/finances")
    expect(base.segment("studio")).toBe("/project/p1/studio")
  })

  it("classifies a project by its business link or starting point", () => {
    expect(workspaceModeOf({ startingPoint: "existing_business" })).toBe("operate")
    expect(workspaceModeOf({ businessId: "biz_1" })).toBe("operate")
    expect(workspaceModeOf({ startingPoint: "from_scratch" })).toBe("build")
    expect(workspaceModeOf({})).toBe("build")
  })

  it("carries no functions in a base reference, so a Server Component may pass one to a Client Component", () => {
    for (const ref of [projectBaseRef("p1"), businessBaseRef("biz_1")]) {
      const roundTripped = JSON.parse(JSON.stringify(ref))
      expect(roundTripped).toEqual(ref)
      expect(Object.values(roundTripped).some((value) => typeof value === "function")).toBe(false)
    }
  })

  it("rebuilds the same links from a reference", () => {
    const fromRef = workspaceBase(businessBaseRef("biz_1"))
    const direct = businessBase("biz_1")
    for (const page of BUSINESS_PAGES) expect(fromRef.href(page)).toBe(direct.href(page))
    for (const target of ["market", "deploy", "studio"]) {
      expect(fromRef.segment(target)).toBe(direct.segment(target))
    }
    expect(workspaceBase(projectBaseRef("p1")).href("growth")).toBe("/project/p1/market")
  })

  it("detects a leaked build target", () => {
    expect(leaksBuildSurface("/project/p1/source")).toBe(true)
    expect(leaksBuildSurface("/business/biz_1/growth")).toBe(false)
  })
})
