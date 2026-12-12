import { describe, expect, it } from "vitest"
import type { AgentReport, AgentReportFinding } from "@/lib/types/autonomous-agents"
import { compareAgentRuns } from "./compare"

function finding(
  title: string,
  detail = "detail",
  severity: AgentReportFinding["severity"] = "medium",
): AgentReportFinding {
  return { title, detail, severity }
}

function report(findings: AgentReportFinding[], actions: AgentReport["actions"] = []): AgentReport {
  return { summary: "summary", findings, actions, generatedAt: 1, parsed: true }
}

describe("compareAgentRuns", () => {
  it("separates new, resolved, persisting and changed findings", () => {
    const before = report([
      finding("Old issue"),
      finding("Still here"),
      finding("Getting worse", "mild", "low"),
    ])
    const after = report([
      finding("Still here"),
      finding("Getting worse", "severe", "high"),
      finding("New issue", "detail", "high"),
    ])

    const comparison = compareAgentRuns({ id: "b", report: before }, { id: "a", report: after })

    expect(comparison.beforeId).toBe("b")
    expect(comparison.afterId).toBe("a")
    expect(comparison.newFindings.map((item) => item.title)).toEqual(["New issue"])
    expect(comparison.resolvedFindings.map((item) => item.title)).toEqual(["Old issue"])
    expect(comparison.persistingFindings.map((item) => item.title)).toEqual(["Still here"])
    expect(comparison.changedFindings).toHaveLength(1)
    expect(comparison.changedFindings[0]?.before.severity).toBe("low")
    expect(comparison.changedFindings[0]?.after.severity).toBe("high")
  })

  it("matches titles case-insensitively and ignores whitespace", () => {
    const before = report([finding("  Checkout   stalls ")])
    const after = report([finding("checkout stalls")])

    const comparison = compareAgentRuns({ id: "b", report: before }, { id: "a", report: after })

    expect(comparison.persistingFindings).toHaveLength(1)
    expect(comparison.newFindings).toHaveLength(0)
    expect(comparison.resolvedFindings).toHaveLength(0)
  })

  it("reports new, removed and persisting actions", () => {
    const before = report(
      [],
      [
        { title: "Old step", detail: "", kind: "do" },
        { title: "Dropped step", detail: "", kind: "review" },
      ],
    )
    const after = report(
      [],
      [
        { title: "New step", detail: "", kind: "review" },
        { title: "Old step", detail: "", kind: "do" },
      ],
    )

    const comparison = compareAgentRuns({ id: "b", report: before }, { id: "a", report: after })

    expect(comparison.newActions.map((action) => action.title)).toEqual(["New step"])
    expect(comparison.removedActions.map((action) => action.title)).toEqual(["Dropped step"])
    expect(comparison.persistingActions.map((action) => action.title)).toEqual(["Old step"])
  })

  it("treats the first report as all new", () => {
    const comparison = compareAgentRuns(null, {
      id: "a",
      report: report([finding("First")], [{ title: "Step", detail: "", kind: "ask" }]),
    })

    expect(comparison.beforeId).toBeNull()
    expect(comparison.newFindings).toHaveLength(1)
    expect(comparison.newActions).toHaveLength(1)
    expect(comparison.resolvedFindings).toHaveLength(0)
    expect(comparison.removedActions).toHaveLength(0)
  })
})
