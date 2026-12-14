import { describe, expect, it } from "vitest"

import { navItemLocked, shellNavigation } from "./dashboard-shell"

describe("shellNavigation", () => {
  it("calls the portfolio link All businesses", () => {
    const portfolio = shellNavigation().find((item) => item.href === "/projects")
    expect(portfolio?.label).toBe("All businesses")
  })

  it("lists destinations only — never a user's own projects", () => {
    for (const item of shellNavigation()) {
      expect(item.href.startsWith("/project/")).toBe(false)
    }
  })

  it("keeps one entry per destination — no second list for connected businesses", () => {
    const hrefs = shellNavigation().map((item) => item.href)
    expect(hrefs).not.toContain("/business")
    expect(new Set(hrefs).size).toBe(hrefs.length)
  })

  it("does not show a lock before the project list has answered", () => {
    expect(navItemLocked("business", { built: false, business: true, known: false })).toBe(false)
    expect(navItemLocked("business", { built: false, business: true, known: true })).toBe(true)
  })

  it("never locks agents behind a built business", () => {
    const agents = shellNavigation().find((item) => item.href === "/agents")
    expect(agents?.requires).toBeUndefined()
    expect(navItemLocked(undefined, { built: true, business: true, known: true })).toBe(false)
  })

  it("unlocks analytics as soon as a real business is known", () => {
    expect(navItemLocked("business", { built: false, business: false, known: true })).toBe(false)
    expect(navItemLocked("business", { built: false, business: false, known: false })).toBe(false)
  })
})
