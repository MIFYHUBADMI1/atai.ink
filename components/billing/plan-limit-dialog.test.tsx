import { describe, expect, it } from "vitest"

import { planLimitCover } from "./plan-limit-dialog"

describe("planLimitCover", () => {
  it("reuses the selling copy when the message names a capability", () => {
    const cover = planLimitCover({ message: "Marketing Studio is not included on this plan" })

    expect(cover.feature).toBe("Marketing Studio")
    expect(cover.requiredPlan).toBeUndefined()
    expect(cover.reason).toBe("Marketing Studio is not included on this plan")
  })

  it("falls back to one honest line for an unnamed limit", () => {
    const cover = planLimitCover({ message: "You have reached the project limit." })

    expect(cover.feature).toBe("This feature")
    expect(cover.requiredPlan).toBe("A higher plan")
    expect(cover.description).toBe("You have reached the project limit.")
    expect(cover.plans).toEqual([])
  })

  it("still renders a cover when the server sent no message", () => {
    const cover = planLimitCover({})

    expect(cover.feature).toBe("This feature")
    expect(cover.description).toBe("Your current plan does not include this action.")
  })
})
