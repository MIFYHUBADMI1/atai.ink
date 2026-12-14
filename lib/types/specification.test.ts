import { describe, expect, it } from "vitest"

import { coerceApplicationSpecification, specificationFromArtifacts } from "./specification"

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

describe("specificationFromArtifacts", () => {
  it("uses the newest final plan before the planner's earlier copy", () => {
    const specification = specificationFromArtifacts([
      { id: "spec", kind: "specification", label: "Plan", status: "ready", content: { title: "Earlier" }, at: 1 },
      { id: "final", kind: "final_spec", label: "Final", status: "ready", content: { title: "SkillHire" }, at: 2 },
    ])

    expect(specification?.title).toBe("SkillHire")
  })

  it("returns nothing when no artifact holds a usable plan", () => {
    expect(specificationFromArtifacts(undefined)).toBeUndefined()
    expect(
      specificationFromArtifacts([
        { id: "raw", kind: "raw_failure", label: "Raw", status: "unparsed", rawText: "not json", at: 1 },
      ]),
    ).toBeUndefined()
  })
})
