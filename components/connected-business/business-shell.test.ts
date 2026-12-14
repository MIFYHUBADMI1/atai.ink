import { describe, expect, it } from "vitest"

import { BUSINESS_NAV } from "./business-shell"

describe("business workspace navigation", () => {
  it("keeps the connected-business destinations in product order", () => {
    expect(BUSINESS_NAV.map((item) => item.label)).toEqual([
      "Overview",
      "Getting started",
      "Applications",
      "SEO & conversion",
      "Analytics",
      "Studio",
      "Social",
      "Knowledge",
      "AI team",
      "Builder",
      "Plan",
      "Money",
      "Settings",
      "Connection",
    ])
  })

  it("never points a business destination at the project workspace", () => {
    for (const item of BUSINESS_NAV) {
      expect(item.href.startsWith("/project")).toBe(false)
    }
  })
})
