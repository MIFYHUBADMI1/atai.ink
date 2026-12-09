import { describe, expect, it } from "vitest"

import { compileCapabilities } from "@/lib/billing/capabilities/compile"
import { CAPABILITY_BY_KEY } from "@/lib/billing/capabilities/registry"

describe("playbooks capability", () => {
  it("is a launched operation, not copy-only wiring", () => {
    const capability = CAPABILITY_BY_KEY.get("learning.playbooks")
    expect(capability).toBeDefined()
    expect(capability?.availability).toBe("launched")
    expect(capability?.copyOnly).toBeUndefined()
    expect(capability?.enforcement).toEqual({ type: "operation", op: "accessPlaybooks" })
  })

  it("compiles a selected playbook capability into the education entitlement", () => {
    const compiled = compileCapabilities({
      planId: "custom",
      selections: [{ key: "learning.playbooks", value: true }],
    })
    expect(compiled.entitlement.education.playbooks).toBe(true)
    expect(compiled.entitlement.access?.accessPlaybooks).toBe(true)
    expect(compiled.warnings).toEqual([])
  })
})
