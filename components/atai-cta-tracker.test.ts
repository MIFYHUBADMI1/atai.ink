import { describe, expect, it } from "vitest"

import { CTA_ATTRIBUTE, ctaLabelFor } from "./atai-cta-tracker"

/** A click target whose nearest marked ancestor carries `label`. */
function clickTarget(label: string | null) {
  return {
    closest: (selector: string) =>
      selector === `[${CTA_ATTRIBUTE}]` && label !== null
        ? { getAttribute: () => label }
        : null,
  }
}

describe("ctaLabelFor", () => {
  it("names the marked control a click landed on", () => {
    expect(ctaLabelFor(clickTarget("start my business"))).toBe("start my business")
  })

  it("ignores an ordinary click", () => {
    expect(ctaLabelFor(clickTarget(null))).toBeNull()
  })

  it("ignores a target that cannot be walked (window, document, text)", () => {
    expect(ctaLabelFor(null)).toBeNull()
    expect(ctaLabelFor({})).toBeNull()
  })

  it("still records a marked control with no label", () => {
    expect(ctaLabelFor(clickTarget(""))).toBe("main_cta")
  })
})
