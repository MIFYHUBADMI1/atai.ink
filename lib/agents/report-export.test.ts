import { describe, expect, it } from "vitest"
import type { AgentReport } from "@/lib/types/autonomous-agents"
import { agentReportFileName, agentReportMarkdown } from "./report-export"

const report: AgentReport = {
  summary: "Traffic fell 18% after the pricing change.",
  findings: [
    {
      title: "Checkout stalls",
      detail: "Visitors stop at /checkout.",
      evidence: "62% exit rate",
      severity: "high",
    },
  ],
  actions: [{ title: "Fix checkout", detail: "Remove the second address step.", kind: "do" }],
  generatedAt: Date.UTC(2026, 0, 2, 3, 4, 5),
  engine: "test/engine",
  parsed: true,
}

describe("agentReportMarkdown", () => {
  it("renders the summary, findings, evidence and next steps", () => {
    const markdown = agentReportMarkdown({
      agentName: "Scout",
      kind: "scout",
      projectName: "Marketly",
      report,
    })

    expect(markdown).toContain("# Scout report")
    expect(markdown).toContain("**Business:** Marketly")
    expect(markdown).toContain("**Agent:** Scout")
    expect(markdown).toContain("Traffic fell 18%")
    expect(markdown).toContain("### 1. Checkout stalls (high)")
    expect(markdown).toContain("> Evidence: 62% exit rate")
    expect(markdown).toContain("1. **Fix checkout** (do)")
    expect(markdown.endsWith("Shared from Atai.\n")).toBe(true)
  })

  it("marks a raw reply and omits the engine when absent", () => {
    const markdown = agentReportMarkdown({
      agentName: "Watch",
      kind: "watch",
      projectName: "Shop",
      report: { ...report, parsed: false, engine: undefined },
    })

    expect(markdown).toContain("**Note:** the engine replied outside the report format")
    expect(markdown).not.toContain("**Engine:**")
  })
})

describe("agentReportFileName", () => {
  it("slugifies the agent name and uses the date", () => {
    expect(
      agentReportFileName({ agentName: "Market Scout!", generatedAt: Date.UTC(2026, 0, 2) }),
    ).toBe("market-scout-report-2026-01-02.md")
  })

  it("falls back when the name has no letters", () => {
    expect(agentReportFileName({ agentName: "!!!", generatedAt: Date.UTC(2026, 0, 2) })).toBe(
      "agent-report-2026-01-02.md",
    )
  })
})
