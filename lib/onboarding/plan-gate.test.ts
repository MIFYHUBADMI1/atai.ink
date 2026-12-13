import { describe, expect, it } from "vitest"

import { needsPlanGate, planGateExemptPath } from "./plan-gate"

describe("planGateExemptPath", () => {
  it("keeps billing, account security and public community surfaces open", () => {
    for (const path of [
      "/dashboard",
      "/dashboard?mission=1",
      "/settings",
      "/settings/billing",
      "/settings/security",
      "/settings/profile",
      "/account",
      "/pricing",
      "/explore",
      "/feature-requests/123",
      "/verify-email-required",
    ]) {
      expect(planGateExemptPath(path)).toBe(true)
    }
  })

  it("locks the workspace surfaces", () => {
    for (const path of ["/new", "/projects", "/project/p1", "/business/b1", "/cofounder", "/agents", "/analytics", "/finances", "/start"]) {
      expect(planGateExemptPath(path)).toBe(false)
    }
  })
})

describe("needsPlanGate", () => {
  it("locks a planless account on a workspace surface", () => {
    expect(needsPlanGate({ planRequired: true, path: "/new" })).toBe(true)
  })

  it("never locks an account the server says has a plan", () => {
    expect(needsPlanGate({ planRequired: false, path: "/new" })).toBe(false)
  })

  it("keeps an exempt path open even while planless", () => {
    expect(needsPlanGate({ planRequired: true, path: "/settings/billing" })).toBe(false)
  })
})
