import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

import { emptyProductSummary } from "@/lib/analytics/product/summary"
import {
  analyticsStarterQuestions,
  buildAnalyticsTeamWorklogSteps,
} from "@/lib/analytics/product/team-chat"

import { AnalyticsTeamChat, AnalyticsTeamPanelView } from "./analytics-team-chat"

const noop = () => {}
const starters = analyticsStarterQuestions({
  ...emptyProductSummary(30),
  engagement: {
    ...emptyProductSummary(30).engagement,
    topRageTargets: [{ label: "Try again", path: "/troubleshooting/layout-breaks-on-mobile", count: 7 }],
  },
})

const worklogSteps = buildAnalyticsTeamWorklogSteps({ message: "Why the rage clicks?", windowDays: 30, hostname: "study.atai.ink" })

function renderPanel(overrides: Partial<Parameters<typeof AnalyticsTeamPanelView>[0]> = {}) {
  return renderToStaticMarkup(
    <AnalyticsTeamPanelView
      hostname="study.atai.ink"
      windowDays={30}
      messages={[]}
      draft=""
      sending={false}
      error={null}
      starters={starters}
      worklogSteps={worklogSteps}
      briefHref="/api/businesses/biz_1/analytics/brief?windowDays=30"
      onDraft={noop}
      onSend={noop}
      onStop={noop}
      onNewChat={noop}
      historyCount={0}
      onOpenHistory={noop}
      onStarter={noop}
      onClose={noop}
      {...overrides}
    />,
  )
}

describe("AnalyticsTeamPanelView", () => {
  it("renders the header, the snapshot pill and the reset control", () => {
    const html = renderPanel()

    expect(html).toContain("Analytics Team")
    expect(html).toContain("study.atai.ink · 30d")
    expect(html).toContain("New chat")
    expect(html).toContain('aria-label="Close Analytics Team"')
  })

  it("uses the founder-edited team identity and links to its settings", () => {
    const html = renderPanel({
      teamName: "Growth Data Desk",
      teamRole: "Retention analyst",
      settingsHref: "/business/biz_1/settings#specialist-teams",
    })
    expect(html).toContain("Growth Data Desk")
    expect(html).toContain("Retention analyst")
    expect(html).toContain('href="/business/biz_1/settings#specialist-teams"')
    expect(html).toContain('aria-label="Customise this team"')
    expect(html).toContain("Ask Growth Data Desk")
  })

  it("offers starter chips drawn from the live window", () => {
    const html = renderPanel()

    expect(html).toContain("Ask about this window")
    expect(html).toContain("Try again")
    expect(html).toContain("What do these numbers actually mean?")
  })

  it("states the price and the grounding in the composer footer", () => {
    const html = renderPanel()

    expect(html).toContain("20 credits / message · Grounded in live data")
    expect(html).toContain("Ask the Analytics Team")
    expect(html).toContain('href="/api/businesses/biz_1/analytics/brief?windowDays=30"')
    expect(html).toContain("Download fix brief")
  })

  it("renders a user bubble and a markdown reply with a copy action", () => {
    const html = renderPanel({
      messages: [
        { id: "u1", role: "user", content: "Why the rage clicks?" },
        { id: "a1", role: "assistant", content: "**Seven** presses on `Try again`." },
      ],
    })

    expect(html).toContain("Why the rage clicks?")
    expect(html).toMatch(/<strong[^>]*>Seven<\/strong>/)
    expect(html).toMatch(/<code[^>]*>Try again<\/code>/)
    expect(html).toContain("Copy")
  })

  it("shows the staged analytics worklog while the reply is being written", () => {
    const html = renderPanel({
      sending: true,
      messages: [{ id: "a1", role: "assistant", content: "" }],
    })

    expect(html).toContain("The Analytics Team is reading the window")
    expect(html).toContain("Opening the 30-day window")
    expect(html).toContain("Reading pages and exits")
    expect(html).not.toContain("Reading the window…")
    expect(html).not.toContain("co-founder")
  })

  it("shows the credits error with a top-up link", () => {
    const html = renderPanel({ error: "This needs 20 credits and you have 4." })

    expect(html).toContain("This needs 20 credits and you have 4.")
    expect(html).toContain("Top up credits")
  })
})

describe("AnalyticsTeamChat", () => {
  it("renders the trigger next to the fix brief", () => {
    const html = renderToStaticMarkup(
      <AnalyticsTeamChat businessId="biz_1" hostname="study.atai.ink" summary={emptyProductSummary(30)} />,
    )

    expect(html).toContain("Ask Analytics Team")
  })
})

describe("starter derivation", () => {
  it("never returns fewer than three chips", () => {
    const quiet = analyticsStarterQuestions(emptyProductSummary(7))
    expect(quiet.length).toBeGreaterThanOrEqual(3)
    expect(vi.isMockFunction(noop)).toBe(false)
  })
})
