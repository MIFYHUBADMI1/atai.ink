import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"

import { SeoSpecialistPanelView, type SeoSpecialistMessage } from "@/components/connected-business/seo-specialist-panel"
import { emptyProductSummary } from "@/lib/analytics/product/summary"
import { buildSeoJourney } from "@/lib/connected-business/seo-journey"
import {
  buildSeoSpecialistWorklogSteps,
  seoSpecialistStarterQuestions,
} from "@/lib/connected-business/seo-specialist-chat"
import type { SeoBriefInput } from "@/lib/connected-business/seo-fix-brief"

const brief: SeoBriefInput = {
  businessName: "Atai Study",
  siteUrl: "https://study.atai.ink/",
  journey: buildSeoJourney({
    businessId: "biz_1",
    hostname: "study.atai.ink",
    verified: true,
    reading: null,
    assessment: null,
    auditStatus: null,
    report: null,
    analysis: null,
    analytics: emptyProductSummary(30),
    auditEnabled: true,
    auditReady: true,
  }),
  reading: null,
  assessment: null,
  audit: null,
}

const context = {
  id: "issue-0",
  kind: "issue" as const,
  title: "Too few public pages",
  severity: "critical" as const,
  evidence: "Three pages were crawled.",
  action: "Publish the plan pages.",
  path: "/pricing",
}

function render(overrides: Partial<React.ComponentProps<typeof SeoSpecialistPanelView>> = {}) {
  return renderToStaticMarkup(
    <SeoSpecialistPanelView
      hostname="study.atai.ink"
      score={42}
      briefInput={brief}
      context={context}
      messages={[]}
      draft=""
      sending={false}
      error={null}
      starters={seoSpecialistStarterQuestions(context)}
      worklogSteps={buildSeoSpecialistWorklogSteps({ message: "How do I fix this?", context })}
      applyingId={null}
      pendingRerun={null}
      onConfirmRerun={() => {}}
      onCancelRerun={() => {}}
      onDraft={() => {}}
      onSend={() => {}}
      onStop={() => {}}
      onNewChat={() => {}}
      historyCount={0}
      onOpenHistory={() => {}}
      onStarter={() => {}}
      onCopyReply={() => {}}
      onApplyToSuggestions={() => {}}
      onClose={() => {}}
      {...overrides}
    />,
  )
}

describe("SeoSpecialistPanelView", () => {
  it("names the persona and the site", () => {
    const html = render()
    expect(html).toContain("Ask SEO Specialist")
    expect(html).toContain("Technical SEO, crawlability, and conversion diagnostics for study.atai.ink")
    expect(html).toContain("study.atai.ink · 42/100")
    expect(html).toContain("Close SEO Specialist")
  })

  it("uses the founder-edited team identity and links to its settings", () => {
    const html = render({
      teamName: "Search Growth Desk",
      teamRole: "Local search lead",
      settingsHref: "/business/biz_1/settings#specialist-teams",
    })
    expect(html).toContain("Ask Search Growth Desk")
    expect(html).toContain("Local search lead")
    expect(html).toContain('href="/business/biz_1/settings#specialist-teams"')
    expect(html).toContain('aria-label="Customise this team"')
  })

  it("shows the clicked item as a context card", () => {
    const html = render()
    expect(html).toContain("Looking at · issue · /pricing")
    expect(html).toContain("critical")
    expect(html).toContain("Too few public pages")
    expect(html).toContain("Three pages were crawled.")
    expect(html).toContain("Recommended:")
    expect(html).toContain("Publish the plan pages.")
  })

  it("pre-populates chips for the item and prices the message", () => {
    const html = render()
    expect(html).toContain("How do I fix this in Next.js? Show me the exact change.")
    expect(html).toContain("Turn this into a Stage 05 file suggestion.")
    expect(html).toContain("Ask about this item")
    expect(html).toContain("20 credits / message")
  })

  it("offers the general audit seed when nothing was clicked", () => {
    const html = render({ context: null, starters: seoSpecialistStarterQuestions(null) })
    expect(html).toContain("Ask about this audit")
    expect(html).toContain("Where should I start with this audit?")
    expect(html).not.toContain("Looking at ·")
  })

  it("gives a reply Copy fix and Apply to Suggestions actions", () => {
    const messages: SeoSpecialistMessage[] = [
      { id: "u1", role: "user", content: "How do I fix this?" },
      { id: "a1", role: "assistant", content: "Give `/pricing` a unique title." },
    ]
    const html = render({ messages })
    expect(html).toContain("How do I fix this?")
    expect(html).toContain("a unique title.")
    expect(html).toContain("Copy fix")
    expect(html).toContain("Apply to Suggestions (Stage 05)")
    expect(html).toContain("SEO Specialist")
  })

  it("asks for a price confirmation before a paid audit runs", () => {
    const html = render({ pendingRerun: { cost: 1500, available: 1400, ready: true } })
    expect(html).toContain("Re-run the SEO audit?")
    expect(html).toContain("1500 credits")
    expect(html).toContain("Balance: 1400")
    expect(html).toContain("Confirm")
    expect(html).toContain("disabled")
    expect(html).toContain("Top up 100 credits first")
  })

  it("enables the confirm button when the balance covers the audit", () => {
    const html = render({ pendingRerun: { cost: 1500, available: 2000, ready: true } })
    expect(html).toContain("Confirm")
    expect(html).not.toContain("Top up")
  })

  it("shows the credits error with a top-up link", () => {
    const html = render({ error: "This needs 20 credits and you have 4." })
    expect(html).toContain("This needs 20 credits and you have 4.")
    expect(html).toContain('href="/settings/billing"')
  })
})
