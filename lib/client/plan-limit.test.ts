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
      "STORAGE_LIMIT_REACHED",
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

  it("never turns a timeout, outage or unconfirmed plan into a plan limit", () => {
    // `AI_UNAVAILABLE` is what a slow co-founder replies with. Treating it as
    // a plan limit showed "needs a higher plan" to founders whose plan was fine.
    for (const code of [
      "AI_UNAVAILABLE",
      "DATABASE_UNAVAILABLE",
      "SERVICE_UNAVAILABLE",
      "ENTITLEMENT_UNAVAILABLE",
      "PAYMENT_UNAVAILABLE",
      "PROVIDER_UNAVAILABLE",
    ]) {
      expect(isPlanLimitCode(code)).toBe(false)
    }
  })
})
