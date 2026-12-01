import { describe, expect, it } from "vitest"

import type { ProductTimelineEvent } from "@/lib/analytics/product/insights"

import {
  buildTimelineItems,
  classifyTimelineEvent,
  filterTimelineItems,
  formatElapsed,
  formatEventClock,
  formatSessionDuration,
  formatSessionMoment,
  sessionActivityStrip,
  sessionAvatarTone,
  sessionBreadcrumb,
  sessionInitials,
  sessionPageTrail,
  shortSessionId,
  timelineFilterCounts,
} from "./session-timeline"

const START = Date.UTC(2026, 11, 1, 0, 13, 8)

const events: ProductTimelineEvent[] = [
  { name: "page_view", kind: "page_view", path: "/courses/getting-ready-to-code", timestamp: START },
  {
    name: "scroll_depth",
    kind: "custom",
    path: "/courses/getting-ready-to-code",
    scrollDepth: 50,
    timestamp: START + 4_000,
  },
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

describe("session timeline formatting", () => {
  it("formats the session moment and event clock in UTC", () => {
    expect(formatSessionMoment(START)).toBe("Dec 1, 2026 • 00:13")
    expect(formatEventClock(START)).toBe("00:13:08")
  })

  it("formats elapsed time from the session start", () => {
    expect(formatElapsed(0)).toBe("+0s")
    expect(formatElapsed(4_000)).toBe("+4s")
    expect(formatElapsed(77_000)).toBe("+1m 17s")
    expect(formatElapsed(3_700_000)).toBe("+1h 1m")
  })

  it("formats the session duration from first to last event", () => {
    expect(formatSessionDuration(0)).toBe("0s")
    expect(formatSessionDuration(45_000)).toBe("45s")
    expect(formatSessionDuration(77_000)).toBe("1m 17s")
    expect(formatSessionDuration(3_600_000)).toBe("1h")
    expect(formatSessionDuration(-5)).toBe("—")
  })

  it("shortens the session id and keeps the avatar colour stable", () => {
    expect(shortSessionId("a6a9de1234567")).toBe("a6a9de")
    expect(shortSessionId("sess_a6a9de")).toBe("a6a9de")
    expect(sessionInitials("a6a9de1234567")).toBe("A6")
    expect(sessionAvatarTone("a6a9de1234567")).toBe(sessionAvatarTone("a6a9de1234567"))
    expect(sessionAvatarTone("a6a9de1234567")).not.toBe(sessionAvatarTone("b7c1f0aa99"))
  })
})

describe("session timeline event classification", () => {
  it("classifies page views, clicks, scroll marks and leaves", () => {
    expect(classifyTimelineEvent(events[0])).toBe("page_view")
    expect(classifyTimelineEvent(events[2])).toBe("click")
    // page_leave also carries scrollDepth — it must not become a scroll mark.
    expect(classifyTimelineEvent(events[7])).toBe("leave")
    // The collector stores scroll marks as name "scroll_depth" with kind "custom".
    expect(classifyTimelineEvent(events[1])).toBe("scroll")
    expect(classifyTimelineEvent({ name: "purchase", kind: "conversion", timestamp: START })).toBe("custom")
  })

  it("caps the card activity strip without losing the hidden count", () => {
    expect(sessionActivityStrip(events)).toEqual({
      kinds: ["page_view", "scroll", "click", "click", "click", "page_view", "click", "leave"],
      hidden: 0,
    })
    expect(sessionActivityStrip(events, 3)).toEqual({
      kinds: ["page_view", "scroll", "click"],
      hidden: 5,
    })
  })

  it("builds the page trail from consecutive page views", () => {
    expect(sessionPageTrail(events)).toEqual(["/courses/getting-ready-to-code", "/learn/lesson-1"])
    expect(sessionBreadcrumb(sessionPageTrail(events), 1)).toEqual({
      shown: ["/courses/getting-ready-to-code"],
      extra: 1,
    })
  })
})

describe("session timeline grouping", () => {
  it("groups consecutive identical clicks on one page", () => {
    const items = buildTimelineItems(events)
    const clusters = items.filter((item) => item.type === "click")

    expect(clusters).toHaveLength(2)
    expect(clusters[0].type === "click" && clusters[0].events).toHaveLength(3)
    expect(clusters[0].type === "click" && clusters[0].label).toBe("Enrol")
    expect(clusters[0].type === "click" && clusters[0].path).toBe("/courses/getting-ready-to-code")
    expect(clusters[1].type === "click" && clusters[1].events).toHaveLength(1)
  })

  it("keeps every click separate in raw mode", () => {
    const items = buildTimelineItems(events, { grouped: false })
    const clicks = items.filter((item) => item.type === "click")

    expect(clicks).toHaveLength(4)
    expect(clicks.every((item) => item.type === "click" && item.events.length === 1)).toBe(true)
  })

  it("does not merge identical clicks across an intervening event", () => {
    const separated: ProductTimelineEvent[] = [
      { name: "click", kind: "click", path: "/", element: { label: "Buy" }, timestamp: START },
      { name: "scroll_depth", kind: "custom", path: "/", scrollDepth: 50, timestamp: START + 1_000 },
      { name: "click", kind: "click", path: "/", element: { label: "Buy" }, timestamp: START + 2_000 },
    ]

    const clicks = buildTimelineItems(separated).filter((item) => item.type === "click")

    expect(clicks).toHaveLength(2)
  })

  it("counts the actions that happened on each page", () => {
    const pages = buildTimelineItems(events).filter((item) => item.type === "page_view")

    expect(pages).toHaveLength(2)
    expect(pages[0].type === "page_view" && pages[0].actions).toBe(4) // scroll + 3 clicks
    expect(pages[1].type === "page_view" && pages[1].actions).toBe(2) // click + leave
  })

  it("filters and counts events by type", () => {
    const items = buildTimelineItems(events)

    expect(timelineFilterCounts(items)).toEqual({ all: 8, pages: 2, clicks: 4, scrolls: 1, other: 1 })
    expect(filterTimelineItems(items, "pages").map((item) => item.type)).toEqual(["page_view", "page_view"])
    expect(filterTimelineItems(items, "clicks")).toHaveLength(2)
    expect(filterTimelineItems(items, "scrolls")).toHaveLength(1)
    expect(filterTimelineItems(items, "other").map((item) => item.type)).toEqual(["leave"])
    expect(filterTimelineItems(items, "all")).toHaveLength(items.length)
  })
})
