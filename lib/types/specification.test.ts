import { describe, expect, it } from "vitest"

import { coerceApplicationSpecification } from "./specification"

describe("coerceApplicationSpecification", () => {
  it("keeps valid fields and drops only the malformed ones", () => {
    const recovery = coerceApplicationSpecification({
      title: "SkillHire",
      applicationType: "web_app",
      description: "Book vetted local operators.",
      purpose: "Book a local pro.",
      targetUsers: ["Homeowners", 42],
      userRoles: ["Customer", "Operator"],
      adminConsole: 17,
    })

    expect(recovery.recovered).toBe(true)
    expect(recovery.specification.title).toBe("SkillHire")
    expect(recovery.specification.userRoles).toEqual(["Customer", "Operator"])
    expect(recovery.specification.targetUsers).toEqual([])
    expect(recovery.specification.adminConsole).toBeUndefined()
    expect([...recovery.droppedFields].sort()).toEqual(["adminConsole", "targetUsers"])
  })

  it("returns an empty but valid plan when nothing could be recovered", () => {
    const recovery = coerceApplicationSpecification({})

    expect(recovery.recovered).toBe(true)
    expect(recovery.specification).toMatchObject({
      applicationType: "web_app",
      title: "",
      description: "",
      purpose: "",
      targetUsers: [],
      userRoles: [],
    })
  })
})
