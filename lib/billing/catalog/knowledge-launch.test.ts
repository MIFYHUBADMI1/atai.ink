import { describe, expect, it } from "vitest"

import { CAPABILITY_BY_KEY } from "@/lib/billing/capabilities/registry"
import { PLAN_DEFINITIONS } from "./plans"

describe("business knowledge base launch", () => {
  it("marks the capability launched instead of a copy-only scaffold", () => {
    const capability = CAPABILITY_BY_KEY.get("knowledge.base")
    expect(capability?.availability).toBe("launched")
    expect(capability?.enforcement).toEqual({ type: "operation", op: "useKnowledgeBase" })
  })

  it("is available on Scale and Enterprise, not Growth", () => {
    expect(PLAN_DEFINITIONS.scale.base.availability.knowledgeBase).toBe(true)
    expect(PLAN_DEFINITIONS.scale.base.bi.knowledgeBase).toBe(true)
    expect(PLAN_DEFINITIONS.scale.base.marketing.knowledgeBase).toBe(true)
    expect(PLAN_DEFINITIONS.enterprise.base.availability.knowledgeBase).toBe(true)
    expect(PLAN_DEFINITIONS.growth.base.availability.knowledgeBase).toBe(false)
  })
})
