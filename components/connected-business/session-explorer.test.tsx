import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"

import type { ProductTimelineEvent, ProductTimelineSession } from "@/lib/analytics/product/insights"

import { SessionExplorer } from "./session-explorer"

const START = Date.UTC(2026, 11, 1, 0, 13, 8)

const events: ProductTimelineEvent[] = [
  { name: "page_view", kind: "page_view", path: "/courses/getting-ready-to-code", timestamp: START },
  { name: "scroll_depth", kind: "custom", path: "/courses/getting-ready-to-code", scrollDepth: 50, timestamp: START + 4_000 },
  {
    name: "click",
    kind: "click",
    path: "/courses/getting-ready-to-code",
    element: { role: "button", label: "Enrol" },
    timestamp: START + 8_000,
  },
  {
    name: "click",
    kind: "click",
    path: "/courses/getting-ready-to-code",
    element: { role: "button", label: "Enrol" },
    timestamp: START + 9_000,
  },
  {
    name: "click",
    kind: "click",
    path: "/courses/getting-ready-to-code",
    element: { role: "button", label: "Enrol" },
    timestamp: START + 10_000,
  },
  { name: "page_view", kind: "page_view", path: "/learn/lesson-1", timestamp: START + 20_000 },
  {
    name: "click",
    kind: "click",
    path: "/learn/lesson-1",
    element: { role: "link", label: "Next lesson" },
    timestamp: START + 25_000,
  },
  { name: "page_leave", kind: "page_leave", path: "/learn/lesson-1", scrollDepth: 72, timestamp: START + 77_000 },
]

const session: ProductTimelineSession = {
  sessionId: "a6a9de1234567",
  visitorId: "v-77bb12",
  startedAt: START,
  endedAt: START + 77_000,
  intentScore: 5,
  events,
}

const older: ProductTimelineSession = {
  sessionId: "b7c1f0aa99",
  startedAt: START - 3_600_000,
  endedAt: START - 3_540_000,
  channel: "paid",
  intentScore: 60,
  events: [{ name: "page_view", kind: "page_view", path: "/pricing", timestamp: START - 3_600_000 }],
}

function render(sessions: ProductTimelineSession[] = [session, older]) {
  return renderToStaticMarkup(<SessionExplorer sessions={sessions} />)
}

describe("SessionExplorer", () => {
  it("formats each session card with its hash, moment, duration, source, count and intent", () => {
    const html = render()

    expect(html).toContain("#a6a9de")
    expect(html).toContain('title="a6a9de1234567"')
    expect(html).toContain("Open session a6a9de")
    expect(html).toContain("Dec 1, 2026 • 00:13")
    expect(html).toContain("1m 17s")
    expect(html).toContain("8 events")
    expect(html).toContain("direct")
    expect(html).toContain("Intent 5")
    expect(html).toContain("/courses/getting-ready-to-code → /learn/lesson-1")
    // the older session is listed too
    expect(html).toContain("#b7c1f0")
    expect(html).toContain("paid")
    expect(html).toContain("Intent 60")
  })

  it("opens the newest session with a filterable, colour-coded event timeline", () => {
    const html = render()

    // page section dividers
    expect(html).toContain("Page view")
    expect(html).toContain("4 actions")
    expect(html).toContain("2 actions")
    expect(html).toContain("/learn/lesson-1")

    // click cluster, expandable to the individual timestamps
    expect(html).toContain("Enrol")
    expect(html).toContain("3 clicks")
    expect(html).toContain("00:13:16")
    expect(html).toContain("00:13:17")
    expect(html).toContain("00:13:18")

    // scroll and leave markers
    expect(html).toContain("Scrolled to 50%")
    expect(html).toContain("Left the page")

    // exact clock and elapsed time on the left of the line
    expect(html).toContain("00:13:08")
    expect(html).toContain("+4s")
    expect(html).toContain("+1m 17s")
  })

  it("offers the type filter and the grouped/raw toggle", () => {
    const html = render()

    for (const label of ["All", "Page views", "Clicks", "Scrolls", "Other"]) {
      expect(html).toContain(`>${label}<`)
    }
    expect(html).toContain("Filter events by type")
    expect(html).toContain("Grouped")
    expect(html).toContain("Raw")
    expect(html).toContain('aria-pressed="true"')
  })

  it("renders a graceful empty state with no sessions", () => {
    const html = render([])

    expect(html).toContain("No sessions yet.")
    expect(html).toContain("A session appears after the snippet")
  })
})
