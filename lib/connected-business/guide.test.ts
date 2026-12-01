import { describe, expect, it } from "vitest"
import type { BusinessObjectiveId } from "@/lib/types/business-intake"
import { INTEGRATION_GUIDE_VERSION, buildIntegrationGuide, trackingPlanFor } from "./guide"

function guide(overrides: Partial<Parameters<typeof buildIntegrationGuide>[0]> = {}) {
  return buildIntegrationGuide({
    projectId: "proj_1",
    businessName: "Corner Bakery",
    appUrl: "https://bakery.example",
    apiBaseUrl: "https://atai.ink/",
    generatedAt: Date.UTC(2026, 0, 2),
    ...overrides,
  })
}

describe("the SDK brief", () => {
  it("tells the agent how to install the package, not just that one exists", () => {
    const text = guide()

    expect(text).toContain("npm install @atai-group/sdk@^1.1.1")
    expect(text).toContain("Node 18 or newer")
    expect(text).toContain('import { Atai } from "@atai-group/sdk"')
    expect(text).toContain("Atai.fromEnv()")
    expect(text).toContain("atai.health.check()")
  })

  it("separates the server secret from the key that ships in the page", () => {
    const text = guide()

    expect(text).toContain("atai_production_pk_")
    expect(text).toContain("https://atai.ink/atai-analytics.js")
    expect(text).toContain("data-atai-key=")
    expect(text).toContain("NEXT_PUBLIC_ATAI_PUBLISHABLE_KEY")
    // The old brief said no browser-safe key existed. One does now.
    expect(text).not.toContain("Atai has no browser-safe key type")
  })

  it("quotes the summary fields the SDK actually returns", () => {
    const text = guide()

    expect(text).toContain("summary.sessions")
    expect(text).toContain("summary.pageViews")
    expect(text).toContain("summary.medianSessionMs")
    expect(text).toContain("summary.topPages")
    expect(text).toContain("summary.journeys")
    expect(text).toContain("summary.referrers")
    expect(text).toContain("summary.directSessions")
    expect(text).toContain("summary.conversions")
    expect(text).toContain("summary.channels")
    expect(text).toContain("summary.campaigns")
    expect(text).toContain("summary.revenue")
    expect(text).toContain("summary.geo.countries")
    expect(text).toContain("summary.forms")
    expect(text).toContain("atai.analytics.funnel")
    expect(text).toContain("atai.analytics.retention")
    expect(text).toContain("atai.analytics.timeline")
    expect(text).toContain("atai.analytics.query")
    expect(text).not.toContain("summary.totals")
  })

  it("records conversions and the browser-side events that make them visible", () => {
    const text = guide()

    expect(text).toContain('kind: "conversion"')
    expect(text).toContain("window.ataiAnalytics.conversion")
    expect(text).toContain("window.ataiAnalytics.identify")
    expect(text).toContain("window.ataiAnalytics.pageview")
    expect(text).toContain("window.ataiAnalytics.flush")
    expect(text).toContain("window.ataiAnalytics.optOut")
    expect(text).toContain("window.ataiAnalytics.q.push")
    expect(text).toContain("time on each page")
    expect(text).toContain("direct")
    expect(text).toContain("revenue:")
    expect(text).toContain("scroll")
    expect(text).toContain("beforeSend(event)")
  })

  it("maps every analytics capability and tells the agent to use the read side", () => {
    const text = guide()

    expect(text).toContain("Use every analytics capability")
    for (const call of [
      "atai.analytics.track",
      "atai.analytics.identify",
      "atai.analytics.summary",
      "atai.analytics.funnel",
      "atai.analytics.retention",
      "atai.analytics.timeline",
      "atai.analytics.query",
    ]) {
      expect(text).toContain(call)
    }
    expect(text).toContain("The funnel, retention, timeline and query reads accept the same `filters`")
    expect(text).toContain("`sampled: true` is a floor")
    expect(text).toContain("Build the read side behind the server key")
  })

  it("tells the founder where the snippet goes and what a visit should send", () => {
    const text = guide()

    expect(text).toContain("Put it on every page, not one page")
    expect(text).toContain("app/layout.tsx")
    expect(text).toContain("pages/_document.tsx")
    expect(text).toContain("index.html")
    expect(text).toContain("data-atai-endpoint=\"https://atai.ink/api/analytics/collect\"")
    expect(text).toContain("What one ordinary visit should send")
    for (const event of ["session_start", "page_view", "click", "scroll_depth", "page_leave", "identify", "conversion"]) {
      expect(text).toContain(`\`${event}\``)
    }
    expect(text).toContain("If only one `page_view` arrives")
    expect(text).toContain("A single visit cannot fill funnels or retention")
    expect(text).toContain("POST /api/analytics/collect")
  })

  it("covers the install locations a real founder is likely to use", () => {
    const text = guide()

    for (const stack of [
      "Next.js App Router",
      "Next.js Pages Router",
      "Remix / React Router",
      "Astro",
      "SvelteKit",
      "Laravel",
      "Ruby on Rails",
      "Django",
      "WordPress",
      "Shopify",
      "Webflow",
      "Squarespace",
      "HubSpot",
      "BigCommerce",
      "Google Tag Manager",
      "Consent manager",
      "Native iOS / Android",
    ]) {
      expect(text).toContain(stack)
    }
    expect(text).toContain("find the one file that renders the document head")
    expect(text).toContain("must never embed the runtime key")
  })

  it("gives a smoke test and a better-data playbook, not only tracking calls", () => {
    const text = guide()

    expect(text).toContain("Prove the browser path in 60 seconds")
    expect(text).toContain("atai_setup_test")
    expect(text).toContain("atai_server_test")
    expect(text).toContain("?atai_debug=1")
    expect(text).toContain("data-atai-debug=\"1\"")
    expect(text).toContain('"accepted":1')
    expect(text).toContain("Events received")

    expect(text).toContain("How to get better data")
    expect(text).toContain("Name events for the question, not the click")
    expect(text).toContain("Track the funnel in order")
    expect(text).toContain("utm_source=newsletter")
    expect(text).toContain("Never send email, name, phone")
    expect(text).toContain("eventId")
    expect(text).toContain("What to track for your business model")
    expect(text).toContain("**SaaS**")
    expect(text).toContain("**Ecommerce**")

    expect(text).toContain("If the analytics page is still empty")
    expect(text).toContain("ORIGIN_NOT_ALLOWED")
    expect(text).toContain("accepted: 0")
    expect(text).toContain("Counts look doubled")
  })

  it("teaches correlation, idempotency and retry-safe usage", () => {
    const text = guide()

    expect(text).toContain("userId")
    expect(text).toContain("visitorId")
    expect(text).toContain("eventId")
    expect(text).toContain("idempotencyKey")
    expect(text).toContain("isRetryable")
    expect(text).toContain("atai_timeout")
  })

  it("never carries a real key, not even in the downloadable copy", () => {
    expect(guide()).toContain("atai_production_<paste-the-runtime-key-from-Atai>")
    expect(guide()).not.toContain("atai_production_abc123")
    expect(guide()).toContain("Paste the runtime key from Atai")
  })

  it("asks for the events behind the goals the founder picked", () => {
    const text = guide({ objectives: ["acquire_customers", "increase_revenue"] })

    expect(text).toContain("`signup`")
    expect(text).toContain("`lead_captured`")
    expect(text).toContain("`checkout_started`")
    expect(text).not.toContain("`job_completed`")
  })

  it("states the version and the address it was written for", () => {
    const text = guide()

    expect(text).toContain(`v${INTEGRATION_GUIDE_VERSION}`)
    expect(text).toContain("https://bakery.example")
    expect(text).toContain("https://atai.ink/sdk")
  })

  it("makes the founder responsible for end-user consent", () => {
    const text = guide()

    expect(text).toContain("Atai does not obtain consent for your visitors")
    expect(text).toContain("installing the snippet is your confirmation that you do")
  })

  it("warns that an unverified domain is not a connection yet", () => {
    expect(guide()).toContain("Domain ownership is not verified yet")
    expect(guide({ verifiedHostname: "bakery.example" })).toContain("Domain ownership verified: **bakery.example**")
  })
})

describe("trackingPlanFor", () => {
  it("always covers signup and payment", () => {
    expect(trackingPlanFor().map((event) => event.name)).toEqual(["signup", "purchase"])
  })

  it("adds the events a goal needs without duplicating the base", () => {
    const names = trackingPlanFor(["increase_revenue", "improve_finances"]).map((event) => event.name)

    expect(names).toEqual(["signup", "purchase", "checkout_started", "refund_issued"])
  })

  it("stays short enough to implement", () => {
    const every: BusinessObjectiveId[] = [
      "acquire_customers",
      "increase_revenue",
      "improve_marketing",
      "improve_website",
      "understand_competitors",
      "improve_retention",
      "automate_operations",
      "improve_finances",
      "expand_markets",
      "improve_performance",
    ]

    expect(trackingPlanFor(every).length).toBeLessThanOrEqual(8)
  })
})
