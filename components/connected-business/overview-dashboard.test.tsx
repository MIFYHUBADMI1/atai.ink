import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"

import type { ProductComparison } from "@/lib/analytics/product/insights"
import { emptyProductSummary } from "@/lib/analytics/product/summary"
import type { BuilderDashboard } from "@/lib/connected-business/builders/service"
import type { SeoAuditDoc } from "@/lib/types/db"

import {
  AnalyticsSummaryCard,
  BuilderSummaryCard,
  ConnectionSummaryCard,
  SeoSummaryCard,
} from "./overview-dashboard"

const summary = {
  ...emptyProductSummary(30),
  sessions: 4,
  visitors: 3,
  pageViews: 10,
  totalEvents: 30,
  newVisitors: 2,
  returningVisitors: 1,
  uniqueConverters: 1,
  conversionRate: 0.33,
  medianPagesPerSession: 3,
  medianSessionMs: 62_000,
  bounceRate: 0.25,
  signals: ["Pricing is where most visits stop."],
}

const comparison: ProductComparison = {
  currentWindowDays: 30,
  previousWindowDays: 30,
  sessions: { current: 4, previous: 2, changePct: 100 },
  visitors: { current: 3, previous: 2, changePct: 50 },
  pageViews: { current: 10, previous: 5, changePct: 100 },
  conversions: { current: 1, previous: 0, changePct: null },
  conversionRate: { current: 0.33, previous: 0, changePct: null },
  revenueMinor: { current: 0, previous: 0, changePct: null },
  revenueComparable: false,
}

const audit = {
  id: "seo_1",
  status: "completed",
  auditScore: { value: 72, version: "1.0", passedWeight: 7, failedWeight: 3, notApplicable: 0 },
  findings: [],
  score: { pass: 7, fail: 3, notObserved: 0 },
  pagesCrawled: 3,
  analysis: {
    headline: "The site is not SEO-ready yet",
    verdict: "One page crawled.",
    scoreExplanation: "Capped.",
    mostCriticalFinding: {
      title: "Only one public page",
      whyItMatters: "Search engines cannot index what does not exist.",
      evidence: "1 page",
      action: "Publish the services pages.",
      findingIds: [],
    },
    issues: [],
    risks: [],
    whereToWork: [],
    nextSteps: [],
  },
} as unknown as SeoAuditDoc

const builder: BuilderDashboard = {
  connections: [
    {
      id: "bld_1",
      provider: "cursor",
      status: "connected",
      connectionType: "api_key",
      capabilities: ["direct_dispatch", "repository"],
      autopilot: false,
      isDefault: true,
      hasCredential: true,
      connectedBy: "u1",
      connectedAt: 1,
    },
    {
      id: "bld_2",
      provider: "github",
      status: "connected",
      connectionType: "github_oauth",
      capabilities: ["task_handoff", "repository"],
      autopilot: false,
      isDefault: false,
      hasCredential: false,
      connectedBy: "u1",
      connectedAt: 2,
    },
  ],
  priorities: [],
  prompt: null,
  tasks: [
    {
      id: "task_2",
      connectionId: "bld_1",
      provider: "cursor",
      title: "Replace the PDF order form",
      businessObjective: "Recover abandoned orders.",
      expectedImpact: "More completed orders.",
      priority: "immediate",
      status: "agent_working",
      approvalStatus: "approved",
      implementationPrompt: "Implement a mobile order form.",
      createdAt: 3,
      updatedAt: 3,
    },
    {
      id: "task_1",
      connectionId: "bld_2",
      provider: "github",
      title: "Fix the checkout copy",
      businessObjective: "Reduce confusion.",
      expectedImpact: "Fewer drop-offs.",
      priority: "short_term",
      status: "awaiting_review",
      approvalStatus: "pending",
      implementationPrompt: "Rewrite the checkout copy.",
      createdAt: 2,
      updatedAt: 2,
    },
    {
      id: "task_0",
      connectionId: "bld_2",
      provider: "github",
      title: "Add a privacy page",
      businessObjective: "Build trust.",
      expectedImpact: "Better conversion.",
      priority: "later",
      status: "completed",
      approvalStatus: "approved",
      implementationPrompt: "Add the privacy page.",
      createdAt: 1,
      updatedAt: 1,
    },
  ],
  githubConnected: true,
  githubUsername: "mira",
  costs: { promptCost: 10, taskCost: 25 },
  lovableOAuth: { callbackUrl: "https://atai.ink/api/builders/lovable/callback", scopes: [] },
  providers: [],
}

const connection = {
  status: "verified" as const,
  label: "Connected",
  firstSeenAt: Date.UTC(2026, 10, 1, 9, 0),
  lastSeenAt: Date.UTC(2026, 10, 4, 12, 0),
  guideIssuedAt: Date.UTC(2026, 9, 30, 8, 0),
}

const render = (element: React.ReactElement) => renderToStaticMarkup(element)

describe("Overview summary cards", () => {
  it("renders the analytics KPI grid and links to the analytics page", () => {
    const html = render(
      <AnalyticsSummaryCard summary={summary} comparison={comparison} href="/business/biz_1/analytics" />,
    )

    expect(html).toContain("Analytics")
    expect(html).toContain("Visits")
    expect(html).toContain("What this means")
    expect(html).toContain("Pricing is where most visits stop.")
    expect(html).toContain('href="/business/biz_1/analytics"')
    expect(html).not.toContain('href="/project/')
  })

  it("asks the founder to install the snippet instead of showing zeroed KPIs", () => {
    const html = render(
      <AnalyticsSummaryCard
        summary={emptyProductSummary(30)}
        comparison={null}
        href="/business/biz_1/analytics"
      />,
    )

    expect(html).toContain("No visits recorded yet")
    expect(html).toContain('href="/business/biz_1/analytics"')
    expect(html).not.toContain("Converted")
    expect(html).not.toContain("What this means")
  })

  it("summarises the SEO score, pages and most critical finding", () => {
    const html = render(
      <SeoSummaryCard
        audit={audit}
        summary={summary}
        enabled
        pagesRead={3}
        assessedAt={Date.UTC(2026, 10, 2, 10, 0)}
        href="/business/biz_1/seo-conversion-audit"
      />,
    )

    expect(html).toContain("SEO &amp; conversion")
    expect(html).toContain("72")
    expect(html).toContain("/ 100")
    expect(html).toContain("3 pages read")
    expect(html).toContain("Audit complete")
    expect(html).toContain("Analytics reporting")
    expect(html).toContain("Most critical finding")
    expect(html).toContain("Only one public page")
    expect(html).toContain('href="/business/biz_1/seo-conversion-audit"')
    expect(html).not.toContain('href="/project/')
  })

  it("says no audit exists yet and links to run the first read", () => {
    const html = render(
      <SeoSummaryCard
        audit={null}
        summary={emptyProductSummary(30)}
        enabled
        pagesRead={0}
        href="/business/biz_1/seo-conversion-audit"
      />,
    )

    expect(html).toContain("No audit yet")
    expect(html).toContain("Run the audit")
    expect(html).toContain('href="/business/biz_1/seo-conversion-audit"')
  })

  it("says when the audit is not enabled for the account", () => {
    const html = render(
      <SeoSummaryCard
        audit={null}
        summary={emptyProductSummary(30)}
        enabled={false}
        pagesRead={0}
        href="/business/biz_1/seo-conversion-audit"
      />,
    )

    expect(html).toContain("not enabled for this account")
    expect(html).not.toContain("No audit yet")
  })

  it("lists connected providers, task counts and the latest task", () => {
    const html = render(<BuilderSummaryCard dashboard={builder} href="/business/biz_1/builder" />)

    expect(html).toContain("Coding agents")
    expect(html).toContain("Cursor")
    expect(html).toContain("GitHub")
    expect(html).toContain("Awaiting review")
    expect(html).toContain("In progress")
    expect(html).toContain("Completed")
    expect(html).toContain("Latest task")
    expect(html).toContain("Replace the PDF order form")
    expect(html).toContain("Agent working")
    expect(html).toContain('href="/business/biz_1/builder"')
    expect(html).not.toContain('href="/project/')
  })

  it("asks the founder to connect an agent when none is connected", () => {
    const html = render(
      <BuilderSummaryCard
        dashboard={{ ...builder, connections: [], tasks: [] }}
        href="/business/biz_1/builder"
      />,
    )

    expect(html).toContain("No coding agent connected")
    expect(html).toContain('href="/business/biz_1/builder"')
  })

  it("does not claim a builder loaded when the read failed", () => {
    const html = render(<BuilderSummaryCard dashboard={null} href="/business/biz_1/builder" />)

    expect(html).toContain("could not be loaded")
  })

  it("summarises the connection status and its facts", () => {
    const html = render(
      <ConnectionSummaryCard
        connection={connection}
        domainVerified
        pagesRead={4}
        hasAssessment
        href="/business/biz_1/connection"
      />,
    )

    expect(html).toContain("Connection")
    expect(html).toContain("Connected")
    expect(html).toContain("First read ready")
    expect(html).toContain("Domain proof")
    expect(html).toContain("First call")
    expect(html).toContain("Last call")
    expect(html).toContain("Key issued")
    expect(html).toContain("4 pages read")
    expect(html).toContain('href="/business/biz_1/connection"')
    expect(html).not.toContain('href="/project/')
  })
})
