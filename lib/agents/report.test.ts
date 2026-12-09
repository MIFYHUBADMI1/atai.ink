import { describe, expect, it } from "vitest"

import { parseAgentReport, extractJsonObject } from "./report"
import { nextRunAtFor, defaultAgentName } from "./labels"

describe("autonomous agent report parsing", () => {
  it("normalises a fenced JSON report", () => {
    const report = parseAgentReport(
      [
        "```json",
        JSON.stringify({
          summary: "The checkout path loses people at the form.",
          findings: [
            { title: "Form friction", detail: "Three fields have no labels.", evidence: "analytics: form_start 40, form_submit 8", severity: "high" },
            { title: "No title", detail: "" },
          ],
          actions: [
            { title: "Label the fields", detail: "Add visible labels and autocomplete.", kind: "do" },
            { title: "Ask the co-founder", detail: "Review the checkout copy.", kind: "ask" },
          ],
        }),
        "```",
      ].join("\n"),
      123,
    )

    expect(report.parsed).toBe(true)
    expect(report.generatedAt).toBe(123)
    expect(report.summary).toContain("checkout")
    expect(report.findings).toHaveLength(1)
    expect(report.findings[0].severity).toBe("high")
    expect(report.actions).toHaveLength(2)
    expect(report.actions[0].kind).toBe("do")
  })

  it("repairs trailing commas before rejecting a reply", () => {
    const report = parseAgentReport(
      '{"summary":"Ready.","findings":[{"title":"A","detail":"B","severity":"low"},],"actions":[],}',
    )
    expect(report.parsed).toBe(true)
    expect(report.findings).toHaveLength(1)
  })

  it("keeps a non-JSON reply verbatim instead of showing an empty report", () => {
    const report = parseAgentReport("I could not read the analytics yet.")
    expect(report.parsed).toBe(false)
    expect(report.raw).toContain("could not read")
    expect(report.summary).toContain("could not read")
    expect(report.findings).toEqual([])
  })

  it("extracts the last balanced object", () => {
    expect(extractJsonObject('prefix {"a":{"b":1}} suffix')).toBe('{"a":{"b":1}}')
  })
})

describe("autonomous agent schedules", () => {
  it("never schedules a manual agent", () => {
    expect(nextRunAtFor("manual")).toBeNull()
  })

  it("schedules daily and weekly agents from now", () => {
    const now = 1_000_000
    expect(nextRunAtFor("daily", now)).toBe(now + 24 * 60 * 60 * 1000)
    expect(nextRunAtFor("weekly", now)).toBe(now + 7 * 24 * 60 * 60 * 1000)
  })

  it("names an agent from its kind and business", () => {
    expect(defaultAgentName("scout", "Acme")).toBe("Scout agent · Acme")
  })
})
