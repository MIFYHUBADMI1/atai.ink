import { describe, expect, it } from "vitest"

import { isPlanLimitCode } from "./plan-limit"

describe("isPlanLimitCode", () => {
  it("recognises every entitlement denial shape", () => {
    for (const code of [
      "PLAN_LIMIT",
      "ENTITLEMENT_DENIED",
      "SEO_UNAVAILABLE",
      "KNOWLEDGE_BASE_NOT_LAUNCHED",
      "SUBDOMAIN_NOT_INCLUDED",
      "CUSTOM_DOMAIN_LIMIT",
      "NO_TEAMS",
      "BUSINESS_LIMIT_REACHED",
    ]) {
      expect(isPlanLimitCode(code)).toBe(true)
    }
  })

  it("leaves credit shortfalls and rate limits to their own dialogs", () => {
    expect(isPlanLimitCode("INSUFFICIENT_CREDITS")).toBe(false)
    expect(isPlanLimitCode("RATE_LIMIT")).toBe(false)
    expect(isPlanLimitCode("RATE_LIMIT_EXCEEDED")).toBe(false)
    expect(isPlanLimitCode(undefined)).toBe(false)
    expect(isPlanLimitCode(null)).toBe(false)
  })
})
