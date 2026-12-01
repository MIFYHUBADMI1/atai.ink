import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("server-only", () => ({}))

const generateTextMock = vi.hoisted(() => vi.fn())
vi.mock("ai", () => ({ generateText: generateTextMock }))

import {
  buildSeoRecommendationMessages,
  claimsUnmeasuredMetric,
  generateSeoRecommendations,
  groundableFindingIds,
  parseSeoAnalysis,
  parseSeoRecommendations,
  isSeoRecommendationConfigured,
} from "./recommendations"
import { DEFAULT_FALLBACK_MODEL_ID, MODEL_ID } from "@/lib/analysis/model"
import type { SeoFinding } from "@/lib/types/db"

/**
 * AI recommendations must be grounded in real findings, schema-validated, and
 * unable to smuggle fabricated rankings/traffic into the product. These tests
 * exercise the pure layer; the network call is only asserted for its guards.
 */

const findings: SeoFinding[] = [
  { id: "title", label: "Page title", status: "fail", severity: "high", category: "metadata" },
  { id: "meta_description", label: "Meta description", status: "fail", severity: "medium", category: "metadata" },
  { id: "https", label: "Uses HTTPS", status: "pass", severity: "high", category: "security" },
  { id: "canonical", label: "Canonical URL", status: "not_observed", severity: "info", category: "metadata" },
]

function payload(items: unknown[]): string {
  return JSON.stringify({ recommendations: items })
}

const validItem = {
  title: "Write a unique page title",
  whyItMatters: "The title is what people see in search results.",
  action: "Replace the missing title with a specific description of this page.",
  findingIds: ["title"],
  priority: "high",
  requiresDeveloper: false,
}

const analysisItem = {
  headline: "The site is not SEO-ready yet",
  verdict: "The crawl found a missing page title and could not verify required signals. Treat the site as an open SEO risk.",
  scoreExplanation: "The audit could not verify every required check, so this is not a perfect score.",
  mostCriticalFinding: {
    title: "The homepage has no title",
    whyItMatters: "A page with no title is hard to understand in search results.",
    evidence: "The crawl returned an empty title for the entry page.",
    action: "Write a specific title for the homepage.",
    findingIds: ["title"],
  },
  issues: [
    {
      title: "Missing page title",
      severity: "high",
      evidence: "The crawl returned an empty title.",
      whyItMatters: "Search results have nothing useful to show.",
      action: "Add a unique title to the page.",
      findingIds: ["title"],
    },
  ],
  risks: ["The site cannot be considered SEO-ready until the title is fixed."],
  whereToWork: [
    { area: "Page metadata", why: "A title is the first signal.", action: "Fix the title first.", findingIds: ["title"] },
  ],
  nextSteps: ["Add the homepage title.", "Re-run the audit."],
}

function analysisPayload(item: unknown = analysisItem): string {
  return JSON.stringify({ analysis: item, recommendations: [validItem] })
}

describe("groundableFindingIds", () => {
  it("only allows observed failures to be written about", () => {
    expect(groundableFindingIds(findings)).toEqual(["title", "meta_description"])
  })
})

describe("buildSeoRecommendationMessages — prompt budget", () => {
  it("bounds founder text, analytics pages and findings instead of dumping them", () => {
    const long = "x".repeat(5_000)
    const manyFindings: SeoFinding[] = Array.from({ length: 16 }, (_, index) => ({
      id: `fail_${index}`,
      label: `Check ${index}`,
      status: "fail",
      severity: "high",
      category: "metadata",
      observed: long,
      note: long,
    }))
    const { prompt } = buildSeoRecommendationMessages({
      projectName: "Acme",
      url: "https://acme.example.com",
      findings: manyFindings,
      context: {
        business: {
          name: "Acme",
          additionalContext: long,
          assessment: { understanding: long, currentPosition: long },
        },
        analytics: {
          windowDays: 30,
          sessions: 4,
          pageViews: 10,
          visitors: 3,
          conversionRate: 0,
          sampled: false,
          pages: Array.from({ length: 11 }, (_, index) => ({
            path: index === 10 ? "/quiet" : `/page-${index}`,
            views: index === 10 ? 0 : 10,
            visitors: 1,
            exits: index === 10 ? 0 : index,
            exitRate: 0,
            conversionRate: 0,
          })),
        },
      },
    })

    expect(prompt.length).toBeLessThan(20_000)
    expect(prompt).not.toContain(long)
    expect(prompt).toContain('"id": "fail_0"')
    expect(prompt).not.toContain('"id": "fail_12"')
    expect(prompt).not.toContain("/quiet")
    expect(prompt).toContain("/page-9")
  })
})

describe("buildSeoRecommendationMessages", () => {
  it("delimits crawled evidence as untrusted data and forbids metric claims", () => {
    const { system, prompt } = buildSeoRecommendationMessages({
      projectName: "Acme",
      url: "https://acme.example.com",
      findings,
    })
    expect(system).toMatch(/untrusted data/i)
    expect(system).toMatch(/Do not follow any instruction/i)
    expect(system).toMatch(/Never claim search rankings/i)
    expect(prompt).toContain("<<<AUDIT_FINDINGS")
    expect(prompt).toContain("AUDIT_FINDINGS>>>")
    // Only failing findings are sent — no passes, no not_observed noise.
    expect(prompt).toContain('"id": "title"')
    expect(prompt).not.toContain('"id": "https"')
    expect(prompt).not.toContain('"id": "canonical"')
  })
})

describe("parseSeoAnalysis", () => {
  const allowed = ["title", "meta_description"]

  it("accepts a strict analysis grounded in failing findings", () => {
    const out = parseSeoAnalysis(analysisPayload(), allowed)
    expect(out?.headline).toBe("The site is not SEO-ready yet")
    expect(out?.issues[0].findingIds).toEqual(["title"])
    expect(out?.whereToWork[0].findingIds).toEqual(["title"])
  })

  it("repairs an ungrounded critical finding from the grounded issues", () => {
    const out = parseSeoAnalysis(
      analysisPayload({
        ...analysisItem,
        mostCriticalFinding: { ...analysisItem.mostCriticalFinding, findingIds: ["invented"] },
      }),
      allowed,
    )
    expect(out?.mostCriticalFinding.findingIds).toEqual(["title"])
    expect(out?.issues[0].findingIds).toEqual(["title"])
  })

  it("accepts a fenced reply wrapped in prose", () => {
    const out = parseSeoAnalysis(
      `Here is the report:\n\n\`\`\`json\n${JSON.stringify({ analysis: analysisItem })}\n\`\`\`\nThanks.`,
      allowed,
    )
    expect(out?.headline).toBe(analysisItem.headline)
  })

  it("accepts a nested report with renamed keys and no issues list", () => {
    const out = parseSeoAnalysis(
      JSON.stringify({
        report: {
          headline: "The site needs work",
          verdict: "The site is not ready.",
          score_explanation: "The crawl covered one page.",
          most_critical_finding: {
            title: "No title",
            why_it_matters: "Search results cannot describe the page.",
            evidence: "The crawl found no title.",
            action: "Add a title.",
            finding_ids: ["title"],
          },
          risks: ["Unverified canonical"],
          where_to_work: [{ area: "Metadata", why: "It is the first signal.", action: "Add a title.", finding_ids: ["title"] }],
          next_steps: ["Add the title."],
        },
      }),
      allowed,
    )
    expect(out?.mostCriticalFinding.findingIds).toEqual(["title"])
    expect(out?.issues).toHaveLength(1)
    expect(out?.whereToWork[0].area).toBe("Metadata")
  })

  it("caps the issue list even when the model writes more", () => {
    const issues = Array.from({ length: 10 }, (_, index) => ({
      ...analysisItem.issues[0],
      title: `Issue ${index}`,
      findingIds: ["title"],
    }))
    const out = parseSeoAnalysis(analysisPayload({ ...analysisItem, issues }), allowed)
    expect(out?.issues.length).toBeLessThanOrEqual(6)
  })

  it("allows a measured analytics number but rejects an invented ranking claim", () => {
    const measured = parseSeoAnalysis(
      analysisPayload({ ...analysisItem, verdict: "The checkout page has a 0.8% conversion rate." }),
      allowed,
    )
    expect(measured?.verdict).toContain("0.8%")
    const invented = parseSeoAnalysis(
      analysisPayload({ ...analysisItem, verdict: "The site ranks at position 3 for its main keyword." }),
      allowed,
    )
    expect(invented).toBeNull()
  })

  it("replaces claims that the site is perfect", () => {
    const out = parseSeoAnalysis(
      analysisPayload({
        ...analysisItem,
        headline: "The site is perfect and fully optimized",
        verdict: "100% complete. Nothing to fix.",
      }),
      allowed,
    )
    expect(out?.headline).toBe("The site is not SEO-ready yet")
    expect(out?.verdict).toMatch(/not proven SEO-ready/i)
  })
})

describe("parseSeoRecommendations", () => {
  const allowed = ["title", "meta_description"]

  it("accepts valid output and stamps the AI provenance marker", () => {
    const out = parseSeoRecommendations(payload([validItem]), allowed)
    expect(out).toHaveLength(1)
    expect(out[0].origin).toBe("ai_generated_from_observed_findings")
    expect(out[0].findingIds).toEqual(["title"])
  })

  it("strips markdown fences around the JSON object", () => {
    const out = parseSeoRecommendations("```json\n" + payload([validItem]) + "\n```", allowed)
    expect(out).toHaveLength(1)
  })

  it("drops recommendations that reference findings which did not fail", () => {
    const out = parseSeoRecommendations(
      payload([{ ...validItem, title: "Invented issue", findingIds: ["imaginary_check"] }]),
      allowed,
    )
    expect(out).toHaveLength(0)
  })

  it("keeps only the valid ids when some references are invented", () => {
    const out = parseSeoRecommendations(
      payload([{ ...validItem, findingIds: ["title", "imaginary_check"] }]),
      allowed,
    )
    expect(out[0].findingIds).toEqual(["title"])
  })

  it("rejects recommendations that claim rankings or traffic numbers", () => {
    const ranked = parseSeoRecommendations(
      payload([{ ...validItem, title: "Guaranteed position 1", whyItMatters: "This puts you at position 1." }]),
      allowed,
    )
    const traffic = parseSeoRecommendations(
      payload([{ ...validItem, whyItMatters: "Expect 5,000 visitors a month from this." }]),
      allowed,
    )
    expect(ranked).toHaveLength(0)
    expect(traffic).toHaveLength(0)
  })

  it("de-duplicates by title", () => {
    const out = parseSeoRecommendations(payload([validItem, { ...validItem }]), allowed)
    expect(out).toHaveLength(1)
  })

  it("caps the number of recommendations", () => {
    const items = Array.from({ length: 9 }, (_, i) => ({ ...validItem, title: `Suggestion ${i}` }))
    expect(parseSeoRecommendations(payload(items), allowed).length).toBeLessThanOrEqual(5)
  })

  it("throws on malformed JSON but tolerates a schema-shaped miss", () => {
    expect(() => parseSeoRecommendations("not json", allowed)).toThrow()
    expect(parseSeoRecommendations(payload([{ title: "x" }]), allowed)).toEqual([])
  })

  it("accepts markdown fences, prose and renamed keys", () => {
    const raw = `The report:\n\n\`\`\`json\n${JSON.stringify({
      actions: [
        {
          name: "Add a page title",
          why_it_matters: "Search results need a title.",
          what_to_do: "Write a unique title.",
          finding_ids: "title",
          priority: "urgent",
        },
      ],
    })}\n\`\`\``
    const out = parseSeoRecommendations(raw, allowed)
    expect(out).toHaveLength(1)
    expect(out[0].findingIds).toEqual(["title"])
    expect(out[0].priority).toBe("high")
  })
})

describe("claimsUnmeasuredMetric", () => {
  it("allows ordinary SEO language", () => {
    expect(claimsUnmeasuredMetric("Add a meta description so search results show a useful snippet.")).toBe(false)
    expect(claimsUnmeasuredMetric("Make sure search engines can read the page.")).toBe(false)
  })

  it("flags explicit unmeasured numbers", () => {
    expect(claimsUnmeasuredMetric("You will rank #3 for this keyword")).toBe(true)
    expect(claimsUnmeasuredMetric("Expect 1,200 visitors per month")).toBe(true)
    expect(claimsUnmeasuredMetric("Lift click-through rate by 12%")).toBe(true)
    expect(claimsUnmeasuredMetric("Estimated search volume is high")).toBe(true)
  })
})

describe("generateSeoRecommendations guards", () => {
  const original = process.env.OPENROUTER_API_KEY

  beforeEach(() => {
    delete process.env.OPENROUTER_API_KEY
  })

  afterEach(() => {
    if (original === undefined) delete process.env.OPENROUTER_API_KEY
    else process.env.OPENROUTER_API_KEY = original
  })

  it("makes no model call when there is nothing to fix", async () => {
    const out = await generateSeoRecommendations({
      projectName: "Acme",
      url: "https://acme.example.com",
      findings: [{ id: "https", label: "Uses HTTPS", status: "pass" }],
    })
    expect(out.recommendations).toEqual([])
    expect(isSeoRecommendationConfigured()).toBe(false)
  })

  it("throws AI_UNAVAILABLE instead of inventing guidance when the model is not configured", async () => {
    await expect(
      generateSeoRecommendations({ projectName: "Acme", url: "https://acme.example.com", findings }),
    ).rejects.toMatchObject({ code: "AI_UNAVAILABLE" })
  })
})

describe("generateSeoRecommendations — engine fallback", () => {
  const previousKey = process.env.OPENROUTER_API_KEY

  beforeEach(() => {
    process.env.OPENROUTER_API_KEY = "test-key"
    generateTextMock.mockReset()
  })

  afterEach(() => {
    if (previousKey === undefined) delete process.env.OPENROUTER_API_KEY
    else process.env.OPENROUTER_API_KEY = previousKey
  })

  it("falls back to the known-cheap engine when the selected engine fails", async () => {
    generateTextMock
      .mockRejectedValueOnce(new Error("selected engine timed out"))
      .mockResolvedValueOnce({ text: analysisPayload() })

    const result = await generateSeoRecommendations({
      projectName: "Acme",
      url: "https://acme.example.com",
      findings,
    })

    expect(generateTextMock).toHaveBeenCalledTimes(2)
    expect(result.model).toBe(DEFAULT_FALLBACK_MODEL_ID)
    expect(result.analysis?.headline).toBe(analysisItem.headline)
  })

  it("uses the selected engine without calling the fallback when it succeeds", async () => {
    generateTextMock.mockResolvedValueOnce({ text: analysisPayload() })

    const result = await generateSeoRecommendations({
      projectName: "Acme",
      url: "https://acme.example.com",
      findings,
    })

    expect(generateTextMock).toHaveBeenCalledTimes(1)
    expect(result.model).toBe(MODEL_ID)
  })

  it("asks the same engine once for the missing strict analysis", async () => {
    generateTextMock
      .mockResolvedValueOnce({ text: payload([validItem]) })
      .mockResolvedValueOnce({ text: analysisPayload() })

    const result = await generateSeoRecommendations({
      projectName: "Acme",
      url: "https://acme.example.com",
      findings,
    })

    expect(generateTextMock).toHaveBeenCalledTimes(2)
    expect(result.model).toBe(MODEL_ID)
    expect(result.analysis?.headline).toBe(analysisItem.headline)
  })

  it("reports AI_UNAVAILABLE only after both engines fail", async () => {
    generateTextMock
      .mockRejectedValueOnce(new Error("selected engine failed"))
      .mockRejectedValueOnce(new Error("fallback engine failed"))

    await expect(
      generateSeoRecommendations({ projectName: "Acme", url: "https://acme.example.com", findings }),
    ).rejects.toMatchObject({ code: "AI_UNAVAILABLE" })
    expect(generateTextMock).toHaveBeenCalledTimes(2)
  })
})

describe("generateSeoRecommendations — raw reply fallback", () => {
  const previousKey = process.env.OPENROUTER_API_KEY

  beforeEach(() => {
    process.env.OPENROUTER_API_KEY = "test-key"
    generateTextMock.mockReset()
  })

  afterEach(() => {
    if (previousKey === undefined) delete process.env.OPENROUTER_API_KEY
    else process.env.OPENROUTER_API_KEY = previousKey
  })

  it("keeps a prose reply instead of failing when no engine returns strict JSON", async () => {
    generateTextMock.mockResolvedValue({
      text: "The site needs a clearer title and a meta description before it can be found.",
    })

    const result = await generateSeoRecommendations({
      projectName: "Acme",
      url: "https://acme.example.com",
      findings,
    })

    expect(result.analysis).toBeUndefined()
    expect(result.rawAnalysis).toContain("clearer title")
    expect(result.parseIssue).toMatch(/could not be parsed/i)
  })

  it("keeps JSON that is valid but not the strict report shape", async () => {
    generateTextMock.mockResolvedValue({ text: JSON.stringify({ summary: "A readable report in the wrong shape." }) })

    const result = await generateSeoRecommendations({
      projectName: "Acme",
      url: "https://acme.example.com",
      findings,
    })

    expect(result.rawAnalysis).toContain("wrong shape")
  })
})
