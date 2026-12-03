import { describe, expect, it } from "vitest"

import { contextSummary, parseUserPrompt } from "./prompt-scaffold"

const scaffold = [
  "You are the Atai SEO Specialist. Produce a detailed suggestion file, not a short chat reply.",
  "Write in Markdown and use exactly these sections:",
  "1. Executive overview",
  "",
  "File title: Fix the pricing page",
  "Scope: page · page /pricing · focus conversion",
  "Founder request: Make the pricing page easier to compare.",
  "",
  "Evidence sources:",
  "- SEO audit (complete; 2026-12-01T10:00:00.000Z · 30-day window) — five failing checks",
  "- Website reading (partial; 2026-12-01T09:00:00.000Z)",
  "",
  "Evidence snapshot (the exact package available for this file):",
  "<evidence>",
  JSON.stringify({
    sources: [
      { label: "SEO audit", completeness: "complete", collectedAt: 1_765_000_000_000, windowDays: 30 },
      { label: "Website reading", completeness: "partial", collectedAt: 1_764_999_000_000 },
    ],
    findings: [{ id: "title_present" }],
  }),
  "</evidence>",
  "",
  "Return only the suggestion file in Markdown.",
].join("\n")

describe("parseUserPrompt", () => {
  it("leaves a normal founder message untouched", () => {
    const parsed = parseUserPrompt("What should I fix first?")
    expect(parsed.text).toBe("What should I fix first?")
    expect(parsed.context).toBeNull()
  })

  it("extracts the founder request and the evidence sources from an automated prompt", () => {
    const parsed = parseUserPrompt(scaffold)

    expect(parsed.text).toBe("Make the pricing page easier to compare.")
    expect(parsed.context?.title).toBe("Fix the pricing page")
    expect(parsed.context?.scope).toBe("page · page /pricing · focus conversion")
    expect(parsed.context?.evidenceCount).toBe(2)
    expect(parsed.context?.sources.map((source) => source.label)).toEqual([
      "SEO audit",
      "Website reading",
    ])
    expect(parsed.text).not.toContain("Scope:")
    expect(parsed.text).not.toContain("<evidence>")
  })

  it("falls back to the readable source list when the snapshot is not JSON", () => {
    const parsed = parseUserPrompt(
      scaffold.replace(/<evidence>[\s\S]*<\/evidence>/, "<evidence>\nnot json\n</evidence>"),
    )

    expect(parsed.text).toBe("Make the pricing page easier to compare.")
    expect(parsed.context?.sources.map((source) => source.label)).toEqual([
      "SEO audit",
      "Website reading",
    ])
  })

  it("does not rewrite a message that only mentions a founder request", () => {
    const parsed = parseUserPrompt("Founder request: add a blog post")
    expect(parsed.text).toBe("Founder request: add a blog post")
    expect(parsed.context).toBeNull()
  })

  it("summarises the context without dumping the evidence", () => {
    const parsed = parseUserPrompt(scaffold)
    expect(parsed.context).not.toBeNull()
    expect(contextSummary(parsed.context!)).toBe(
      "Context attached: 2 evidence sources (SEO audit, Website reading)",
    )
  })

  it("uses the singular label for one source", () => {
    expect(
      contextSummary({
        request: "x",
        sources: [{ label: "SEO audit" }],
        evidenceCount: 1,
      }),
    ).toBe("Context attached: 1 evidence source (SEO audit)")
  })

  it("says only that context is attached when no source is named", () => {
    expect(contextSummary({ request: "x", sources: [], evidenceCount: 0 })).toBe("Context attached")
  })
})
