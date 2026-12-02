import { describe, expect, it } from "vitest"

import { normalizePackageInput } from "./catalog"
import { PACKAGE_KIND_FOR_CAMPAIGN } from "@/lib/types/growth-packages"

const VALID = {
  kind: "seo_visibility" as const,
  name: "SEO & Visibility Package",
  description: "Five posts plus one expert article.",
  creditsPrice: 12_000,
  blogPostCredits: 5,
  expertPostIncluded: true,
  expertPostSlaDays: 2,
}

describe("normalizePackageInput", () => {
  it("accepts a complete package and keeps the admin's numbers", () => {
    const result = normalizePackageInput(VALID)
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.value).toMatchObject({
      kind: "seo_visibility",
      creditsPrice: 12_000,
      blogPostCredits: 5,
      expertPostIncluded: true,
      expertPostSlaDays: 2,
      active: true,
    })
  })

  it("trims the name and keeps an inactive package inactive", () => {
    const result = normalizePackageInput({ ...VALID, name: "  SEO  ", active: false })
    expect(result.ok && result.value.name).toBe("SEO")
    expect(result.ok && result.value.active).toBe(false)
  })

  it("defaults the expert window to two business days", () => {
    const result = normalizePackageInput({ ...VALID, expertPostSlaDays: undefined })
    expect(result.ok && result.value.expertPostSlaDays).toBe(2)
  })

  it("keeps the search inclusions the admin typed", () => {
    const result = normalizePackageInput({ ...VALID, seoOptimisations: 3, visibilityLiftPercent: 25 })
    expect(result.ok && result.value.seoOptimisations).toBe(3)
    expect(result.ok && result.value.visibilityLiftPercent).toBe(25)
  })

  it("reads a package saved before the inclusions existed as having none", () => {
    const result = normalizePackageInput(VALID)
    expect(result.ok && result.value.seoOptimisations).toBe(0)
    expect(result.ok && result.value.visibilityLiftPercent).toBe(0)
  })

  it("refuses a visibility lift that is not a percentage", () => {
    expect(normalizePackageInput({ ...VALID, visibilityLiftPercent: 140 }).ok).toBe(false)
    expect(normalizePackageInput({ ...VALID, seoOptimisations: -1 }).ok).toBe(false)
  })

  it("refuses an unknown package type", () => {
    const result = normalizePackageInput({ ...VALID, kind: "ads" as never })
    expect(result.ok).toBe(false)
  })

  it("refuses an empty name", () => {
    expect(normalizePackageInput({ ...VALID, name: "   " }).ok).toBe(false)
  })

  it("refuses an expert post with no delivery window", () => {
    const result = normalizePackageInput({ ...VALID, expertPostSlaDays: 0 })
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.message).toMatch(/delivery window/i)
  })

  it("refuses a delivery window when no expert post is included", () => {
    const result = normalizePackageInput({ ...VALID, expertPostIncluded: false, expertPostSlaDays: 3 })
    expect(result.ok).toBe(false)
  })

  it("allows a package with no expert post and no window", () => {
    const result = normalizePackageInput({ ...VALID, expertPostIncluded: false, expertPostSlaDays: 0 })
    expect(result.ok && result.value.expertPostIncluded).toBe(false)
  })

  it("clamps a price that is not a usable integer", () => {
    expect(normalizePackageInput({ ...VALID, creditsPrice: 0 }).ok).toBe(false)
    expect(normalizePackageInput({ ...VALID, creditsPrice: Number.NaN }).ok).toBe(false)
  })
})

describe("PACKAGE_KIND_FOR_CAMPAIGN", () => {
  it("maps the SEO campaign type to the visibility package", () => {
    expect(PACKAGE_KIND_FOR_CAMPAIGN.seo_package).toBe("seo_visibility")
  })

  it("leaves a manual campaign with no package requirement", () => {
    expect(PACKAGE_KIND_FOR_CAMPAIGN.manual).toBeUndefined()
  })
})
