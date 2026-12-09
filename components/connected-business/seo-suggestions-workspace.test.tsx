import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"

import type { SeoSuggestionDoc, SeoSuggestionSummary } from "@/lib/types/seo-suggestion"

import { scopeLabel, SeoSuggestionsWorkspace } from "./seo-suggestions-workspace"

const summary: SeoSuggestionSummary = {
  id: "sug_1",
  scope: "focus",
  focus: "Improve homepage SEO",
  title: "Improve homepage SEO",
  status: "completed",
  implementationStatus: "proposed",
  createdAt: 1_700_000_000_000,
  updatedAt: 1_700_000_000_000,
}

const detail: SeoSuggestionDoc = {
  id: "sug_1",
  businessId: "biz_1",
  projectId: "proj_1",
  userId: "user_1",
  scope: "focus",
  focus: "Improve homepage SEO",
  request: "Investigate the homepage",
  requestKey: "homepage_seo",
  title: "Improve homepage SEO",
  status: "completed",
  implementationStatus: "proposed",
  attempts: 1,
  content: "## Executive overview\n\n| Check | Result |\n| --- | --- |\n| Title | ✅ Pass |\n| Canonical | ❌ Fail |",
  evidence: { capturedAt: 1_700_000_000_000, hostname: "study.atai.ink", verified: true, sources: [], opportunities: [] },
  createdAt: 1_700_000_000_000,
  updatedAt: 1_700_000_000_000,
}

function render(overrides: Partial<Parameters<typeof SeoSuggestionsWorkspace>[0]> = {}) {
  return renderToStaticMarkup(
    <SeoSuggestionsWorkspace
      businessId="biz_1"
      suggestions={[summary]}
      suggestionsLoading={false}
      suggestionsError={null}
      selected="sug_1"
      detail={detail}
      busyRequest={null}
      draft={null}
      onClearDraft={() => {}}
      customRequest=""
      onCustomRequest={() => {}}
      onRequest={() => {}}
      onSelect={() => {}}
      pages={[{ path: "/pricing" }, { path: "/" }]}
      kpis={{ seoScore: 30, pagesCrawled: 1, exitRate: 0, windowDays: 30 }}
      footer={<div>footer</div>}
      {...overrides}
    />,
  )
}

describe("SeoSuggestionsWorkspace", () => {
  it("splits the stage into an action hub and a document canvas", () => {
    const html = render()
    expect(html).toContain("Ask the SEO Specialist")
    expect(html).toContain("Site-wide")
    expect(html).toContain("Page-specific")
    // one column is 2fr, the other 3fr on desktop
    expect(html).toContain("lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]")
    // the file title appears once in the canvas toolbar, not repeated per section
    // Action card, file card, canvas toolbar: one line each, no repeated header.
    expect(html.split("Improve homepage SEO").length - 1).toBeLessThanOrEqual(3)
  })

  it("shows saved files to a read-only member without the request hub", () => {
    const html = render({ canRequest: false })

    expect(html).not.toContain("Ask the SEO Specialist")
    expect(html).toContain("Only the owner can ask the SEO Specialist for a new suggestion file.")
    expect(html).toContain("Improve homepage SEO")
  })

  it("uses a modern command bar with the price badge and an inline Generate", () => {
    const html = render()
    expect(html).toContain("Cost: 20 credits")
    expect(html).toContain("placeholder=\"Describe your own request")
    expect(html).toContain("Generate")
  })

  it("renders the document toolbar actions and KPI strip", () => {
    const html = render()
    expect(html).toContain("Copy markdown")
    expect(html).toContain("Download .md")
    expect(html).toContain("/api/businesses/biz_1/seo-suggestions/sug_1?format=markdown")
    expect(html).toContain("30/100")
    expect(html).toContain("Exit rate · 30d")
    // the markdown is rendered as markup, not printed
    expect(html).toContain("<table")
    expect(html).not.toContain("|| --- |")
  })

  it("bounds the reader so a long file scrolls inside the canvas, not the page", () => {
    const html = render()
    // the canvas owns its height and its own scroll container
    // Contained on desktop only; on phones the page scrolls naturally.
    expect(html).toContain("lg:max-h-[70dvh]")
    expect(html).not.toMatch(/(^|[" ])max-h-\[70dvh\]/)
    expect(html).toContain("lg:h-[calc(100dvh-8rem)]")
    expect(html).toContain("overflow-y-auto")
    // the file switcher list is capped too, so many files cannot stretch the column
    expect(html).toContain("max-h-[15rem]")
  })

  it("shows an opening state instead of a false empty canvas while a file loads", () => {
    const html = render({ detail: null })
    expect(html).toContain("Opening the file…")
    expect(html).not.toContain("No file open")
  })

  it("marks the clicked action busy so the button never looks dead", () => {
    const html = render({ busyRequest: "homepage_seo" })
    expect(html).toContain('aria-busy="true"')
    expect(html).toContain("animate-spin")
  })

  it("never names the model the specialist runs on", () => {
    const html = render()
    expect(html.toLowerCase()).not.toContain("ernie")
    expect(html).not.toContain("baidu/")
    expect(html.toLowerCase()).not.toContain("openrouter")
    expect(html.toLowerCase()).not.toContain(":free")
  })

  it("shows a progress stepper while a file is being written", () => {
    const html = render({ busyRequest: "suggestions" })
    expect(html).toContain("Writing the suggestion file…")
    expect(html).toContain("Analysing the page crawl and analytics snapshot…")
    expect(html).toContain("Formatting the suggestion file…")
    expect(html).not.toContain("Copy markdown")
  })

  it("offers a retry when the last file failed", () => {
    const html = render({ detail: { ...detail, status: "failed", content: undefined, error: "The model timed out." } })
    expect(html).toContain("The model timed out.")
    expect(html).toContain("Try again")
  })

  it("labels the scope of a file once", () => {
    expect(scopeLabel(detail)).toBe("Improve homepage SEO")
    expect(scopeLabel({ scope: "page", pagePath: "/pricing" })).toBe("Page /pricing")
    expect(scopeLabel({ scope: "site" })).toBe("Whole website")
    expect(scopeLabel({ scope: "custom" })).toBe("Custom request")
  })
})
