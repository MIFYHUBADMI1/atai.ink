import { beforeEach, describe, expect, it, vi } from "vitest"

const { state } = vi.hoisted(() => ({ state: { hostname: null as string | null } }))

vi.mock("./anchor", () => ({
  verifiedHostnameForBusiness: async () => state.hostname,
}))

import type { MirrorProject } from "@/lib/types/project"
import { auditableSiteUrl, previewSiteUrl } from "./site-url"

function project(overrides: Partial<MirrorProject> = {}): MirrorProject {
  return { id: "p1", name: "Acme", ...overrides } as MirrorProject
}

beforeEach(() => {
  state.hostname = null
})

describe("auditableSiteUrl", () => {
  it("uses a successful deployment's URL for a build project", async () => {
    const site = await auditableSiteUrl(
      project({ deployment: { status: "success", productionUrl: "https://acme.atai.app" } as MirrorProject["deployment"] }),
    )

    expect(site).toEqual({ url: "https://acme.atai.app", source: "deployment" })
  })

  it("refuses an undeployed build project", async () => {
    const site = await auditableSiteUrl(project({ deployment: { status: "idle" } as MirrorProject["deployment"] }))

    expect(site).toBeNull()
  })

  it("refuses a failed deployment even when a URL is recorded", async () => {
    const site = await auditableSiteUrl(
      project({ deployment: { status: "failed", productionUrl: "https://acme.atai.app" } as MirrorProject["deployment"] }),
    )

    expect(site).toBeNull()
  })

  it("uses the proved hostname for a connected business", async () => {
    state.hostname = "acme.com"

    const site = await auditableSiteUrl(project({ businessId: "biz_1" }))

    expect(site).toEqual({ url: "https://acme.com", source: "business-domain" })
  })

  it("uses the authorised business when the anchor project has no business stamp", async () => {
    state.hostname = "acme.com"

    const site = await auditableSiteUrl(project(), "biz_1")

    expect(site).toEqual({ url: "https://acme.com", source: "business-domain" })
  })

  it("refuses a connected business with no proved address", async () => {
    const site = await auditableSiteUrl(project({ businessId: "biz_1" }))

    expect(site).toBeNull()
  })

  it("prefers the deployment URL when both exist", async () => {
    state.hostname = "acme.com"

    const site = await auditableSiteUrl(
      project({
        businessId: "biz_1",
        deployment: { status: "success", productionUrl: "https://app.acme.com" } as MirrorProject["deployment"],
      }),
    )

    expect(site).toEqual({ url: "https://app.acme.com", source: "deployment" })
  })
})

describe("previewSiteUrl", () => {
  it("keeps the audited address when the site was read at the same https host", () => {
    const site = { url: "https://acme.com", source: "business-domain" as const }

    expect(previewSiteUrl(site, "https://acme.com/pricing")).toBe("https://acme.com")
  })

  it("previews a site that only serves http on the address it was read at", () => {
    const site = { url: "https://acme.com", source: "business-domain" as const }

    expect(previewSiteUrl(site, "http://acme.com/pricing")).toBe("http://acme.com")
  })

  it("never previews a different host", () => {
    const site = { url: "https://acme.com", source: "business-domain" as const }

    expect(previewSiteUrl(site, "https://other.example/pricing")).toBe("https://acme.com")
    expect(previewSiteUrl(site, "https://www.acme.com/pricing")).toBe("https://acme.com")
  })

  it("keeps the deployment address for a build project", () => {
    const site = { url: "https://app.atai.app", source: "deployment" as const }

    expect(previewSiteUrl(site, "http://app.atai.app/")).toBe("https://app.atai.app")
  })

  it("falls back on a malformed read address", () => {
    const site = { url: "https://acme.com", source: "business-domain" as const }

    expect(previewSiteUrl(site, "not a url")).toBe("https://acme.com")
  })
})
