import { describe, expect, it } from "vitest"

import type { ProductHeatmapCell } from "@/lib/analytics/product/summary"

import {
  formatZoneCoordinate,
  groupClickZones,
  isDynamicRoute,
  previewBlocker,
  previewLabel,
  previewScale,
  previewUrl,
  zoneIntensity,
  zoneKey,
  zoneShare,
  zoneSize,
} from "./click-zone-view"

const cells: ProductHeatmapCell[] = [
  { path: "/pricing", xPct: 50, yPct: 80, count: 5 },
  { path: "/", xPct: 10, yPct: 20, count: 3 },
  { path: "/", xPct: 40, yPct: 60, count: 9 },
]

describe("groupClickZones", () => {
  it("groups by page and ranks the pages by total clicks", () => {
    const pages = groupClickZones(cells)

    expect(pages.map((page) => page.path)).toEqual(["/", "/pricing"])
    expect(pages[0].total).toBe(12)
    expect(pages[1].total).toBe(5)
  })

  it("keeps the hottest zone first inside a page", () => {
    expect(groupClickZones(cells)[0].cells.map((cell) => cell.count)).toEqual([9, 3])
  })

  it("has nothing to rank when no click was recorded", () => {
    expect(groupClickZones([])).toEqual([])
  })
})

describe("previewBlocker", () => {
  it("refuses a route that has a parameter", () => {
    expect(isDynamicRoute("/troubleshooting/:id")).toBe(true)
    expect(isDynamicRoute("/blog/[slug]")).toBe(true)
    expect(isDynamicRoute("/docs/[...rest]")).toBe(true)
    expect(isDynamicRoute("/learn/getting-ready-to-code/the-tools-you-need")).toBe(false)
    expect(previewBlocker("/troubleshooting/:id")).toBe("dynamic")
    expect(previewBlocker("/troubleshooting/:id", { siteUrl: "https://shop.example.com" })).toBe("dynamic")
  })

  it("never renders a relative preview of this workspace", () => {
    expect(previewBlocker("/register")).toBe("origin")
    expect(previewBlocker("/business/biz_1/analytics")).toBe("origin")
    expect(previewBlocker("/register", { siteUrl: "https://shop.example.com" })).toBeNull()
    // On the founder's own site, /business/... is an ordinary path.
    expect(previewBlocker("/business/biz_1/analytics", { siteUrl: "https://shop.example.com" })).toBeNull()
  })
})

describe("previewScale", () => {
  it("fits a desktop frame to the available width", () => {
    expect(previewScale(880, { width: 1280, height: 800 })).toBeCloseTo(0.6875)
  })

  it("keeps a phone frame from growing taller than the card", () => {
    expect(previewScale(880, { width: 390, height: 844 }, 620)).toBeCloseTo(620 / 844)
  })

  it("never enlarges a small frame", () => {
    expect(previewScale(1200, { width: 390, height: 844 }, 2000)).toBe(1)
  })
})

describe("previewUrl", () => {
  it("loads the founder's own origin, never this workspace", () => {
    expect(previewUrl("/register", "https://shop.example.com")).toBe("https://shop.example.com/register")
    expect(previewUrl("/", "https://shop.example.com")).toBe("https://shop.example.com/")
    expect(previewUrl("/learn/tools", "https://shop.example.com/app")).toBe("https://shop.example.com/learn/tools")
  })

  it("keeps the relative path when there is no site to point at", () => {
    expect(previewUrl("/register", null)).toBe("/register")
    expect(previewUrl("/register", "not a url")).toBe("/register")
  })

  it("refuses a stored address that is not an http(s) URL", () => {
    expect(previewUrl("/login", "javascript:alert(1)")).toBe("/login")
    expect(previewBlocker("/login", { siteUrl: "javascript:alert(1)" })).toBe("origin")
    expect(previewBlocker("/login", { siteUrl: "ftp://shop.example.com" })).toBe("origin")
  })

  it("never lets a stored path escape the site's origin", () => {
    expect(previewUrl("//evil.example/login", "https://shop.example.com")).toBe(
      "https://shop.example.com/evil.example/login",
    )
  })

  it("marks the preview so the collector ignores it", () => {
    expect(previewUrl("/login", "https://shop.example.com", { preview: true })).toBe(
      "https://shop.example.com/login?atai_preview=1",
    )
    expect(previewUrl("/search?q=x", "https://shop.example.com", { preview: true })).toBe(
      "https://shop.example.com/search?q=x&atai_preview=1",
    )
    expect(previewLabel("/login", "https://shop.example.com")).toBe("shop.example.com/login")
  })

  it("shows the host in the address bar for a remote page", () => {
    expect(previewLabel("/register", "https://shop.example.com")).toBe("shop.example.com/register")
    expect(previewLabel("/register")).toBe("/register")
  })
})

describe("heat maths", () => {
  it("weights a zone by its share of the busiest zone", () => {
    expect(zoneIntensity(9, 9)).toBe(1)
    expect(zoneIntensity(0, 9)).toBe(0)
    expect(zoneIntensity(9, 0)).toBe(0)
    expect(zoneIntensity(4, 9)).toBeLessThan(1)
  })

  it("sizes a blob between the small and large bounds", () => {
    expect(zoneSize(0)).toBe(64)
    expect(zoneSize(1)).toBe(194)
    expect(zoneSize(0.5)).toBeGreaterThan(zoneSize(0))
  })

  it("reports the zone's share of the page", () => {
    expect(zoneShare(9, 12)).toBe(75)
    expect(zoneShare(1, 0)).toBe(0)
  })

  it("keys and labels a zone from its stored position", () => {
    const cell = cells[2]
    expect(zoneKey(cell)).toBe("/-40-60")
    expect(formatZoneCoordinate(cell)).toBe("X: 40% • Y: 60%")
  })
})
