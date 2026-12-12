import { describe, expect, it } from "vitest"

import { normalizeSeoAnalysis } from "./analysis-normalize"

describe("normalizeSeoAnalysis", () => {
  it("fills missing lists so every consumer can map them", () => {
    const analysis = normalizeSeoAnalysis({
      headline: "H",
      verdict: "V",
      scoreExplanation: "S",
      mostCriticalFinding: {
        title: "T",
        whyItMatters: "W",
        evidence: "E",
        action: "A",
        findingIds: ["f1"],
      },
    } as never)

    expect(analysis).not.toBeNull()
    expect(analysis?.issues).toEqual([])
    expect(analysis?.risks).toEqual([])
    expect(analysis?.whereToWork).toEqual([])
    expect(analysis?.nextSteps).toEqual([])
  })

  it("keeps valid entries and drops malformed ones", () => {
    const analysis = normalizeSeoAnalysis({
      headline: "H",
      verdict: "V",
      scoreExplanation: "S",
      mostCriticalFinding: {
        title: "T",
        whyItMatters: "W",
        evidence: "E",
        action: "A",
        findingIds: ["f1"],
      },
      issues: [
        {
          title: "Missing title",
          severity: "high",
          evidence: "e",
          whyItMatters: "w",
          action: "a",
          findingIds: ["f1"],
        },
        null,
      ],
      risks: ["risk", 3],
      whereToWork: [{ area: "Speed", why: "w", action: "a", findingIds: ["f1"] }, "bad"],
      nextSteps: ["step", null],
    } as never)

    expect(analysis?.issues).toHaveLength(1)
    expect(analysis?.issues[0].title).toBe("Missing title")
    expect(analysis?.risks).toEqual(["risk"])
    expect(analysis?.whereToWork).toHaveLength(1)
    expect(analysis?.nextSteps).toEqual(["step"])
  })

  it("returns null for a missing report", () => {
    expect(normalizeSeoAnalysis(null)).toBeNull()
    expect(normalizeSeoAnalysis(undefined)).toBeNull()
  })
})
