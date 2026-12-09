import { describe, expect, it } from "vitest"

import { knowledgeScopeFilter } from "./scope"

describe("knowledge scope", () => {
  it("is always scoped to one business", () => {
    const filter = knowledgeScopeFilter("biz-1", "user-1")
    expect(filter.businessId).toBe("biz-1")
  })

  it("shares business documents but shows private conversations only to their owner", () => {
    const filter = knowledgeScopeFilter("biz-1", "user-1")
    expect(filter.$or).toEqual([
      { visibility: "business" },
      { visibility: "private", ownerUserId: "user-1" },
    ])
  })

  it("gives two members different private branches", () => {
    const first = knowledgeScopeFilter("biz-1", "user-1")
    const second = knowledgeScopeFilter("biz-1", "user-2")
    expect(first.$or).not.toEqual(second.$or)
  })
})
