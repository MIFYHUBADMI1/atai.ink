import { describe, expect, it } from "vitest"

import type { ProductEvent } from "./summary"
import {
  buildCustomerInsights,
  parseCustomerInsightSegment,
  parseCustomerInsightWindow,
  personKeyOf,
  type CustomerInsightWindow,
} from "./customer-insights"

const DAY = 24 * 60 * 60 * 1000
const NOW = Date.UTC(2026, 5, 1, 12)

function event(
  projectId: string,
  userId: string,
  timestamp: number,
  overrides: Partial<ProductEvent> = {},
): { projectId: string; event: ProductEvent } {
  return {
    projectId,
    event: {
      name: "page_view",
      kind: "page_view",
      path: "/",
      sessionId: `${userId}-session`,
      userId,
      timestamp,
      ...overrides,
    },
  }
}

function build(
  rows: Array<{ projectId: string; event: ProductEvent }>,
  options: {
    window?: CustomerInsightWindow
    windowDays?: number
    previousPersonKeys?: ReadonlySet<string>
  } = {},
) {
  const window = options.window ?? 90
  const windowDays = options.windowDays ?? 90
  return buildCustomerInsights(rows, {
    window,
    windowDays,
    since: NOW - windowDays * DAY,
    until: NOW,
    previousPersonKeys: options.previousPersonKeys,
    personLimit: 100,
  })
}

describe("customer insights", () => {
  it("parses the supported windows and segments", () => {
    expect(parseCustomerInsightWindow("7")).toBe(7)
    expect(parseCustomerInsightWindow("90")).toBe(90)
    expect(parseCustomerInsightWindow("all")).toBe("all")
    expect(parseCustomerInsightWindow("nonsense")).toBe(30)
    expect(parseCustomerInsightSegment("at_risk")).toBe("at_risk")
    expect(parseCustomerInsightSegment("power")).toBe("power")
    expect(parseCustomerInsightSegment("unactivated")).toBe("unactivated")
    expect(parseCustomerInsightSegment("nonsense")).toBe("all")
  })

  it("does not treat an event with no identity as a person", () => {
    expect(personKeyOf("p1", { name: "page_view", timestamp: NOW })).toBeNull()
    const insights = build([{ projectId: "p1", event: { name: "page_view", timestamp: NOW } }])
    expect(insights.health.activePeople).toBe(0)
    expect(insights.identity.unidentifiedEvents).toBe(1)
  })

  it("is empty rather than invented when there are no events", () => {
    const insights = build([])
    expect(insights.health.activePeople).toBe(0)
    expect(insights.cohorts).toEqual([])
    expect(insights.insights).toEqual([])
    expect(insights.identity.note).toContain("No user IDs were sent")
    expect(insights.activation).toBeNull()
  })

  it("separates champions, slipping users, unactivated signups and new arrivals", () => {
    const rows = [
      // Champion: recent, frequent, paid.
      event("p1", "champion", NOW - 60 * DAY),
      event("p1", "champion", NOW - 50 * DAY, { sessionId: "c2" }),
      event("p1", "champion", NOW - 2 * DAY, { sessionId: "c3", name: "invite", kind: "custom", revenueMinor: 4900, currency: "USD" }),
      event("p1", "champion", NOW - 1 * DAY, { sessionId: "c4", name: "export", kind: "custom" }),
      // Slipping: used it twice, including a core action, gone for 20 days.
      event("p1", "slipping", NOW - 60 * DAY),
      event("p1", "slipping", NOW - 59 * DAY, { sessionId: "s1", name: "create_report", kind: "custom" }),
      event("p1", "slipping", NOW - 20 * DAY, { sessionId: "s2" }),
      // Window shopper: two sessions, no core action.
      event("p1", "shopper", NOW - 25 * DAY),
      event("p1", "shopper", NOW - 20 * DAY, { sessionId: "sh2" }),
      // New arrival.
      event("p1", "new", NOW - 2 * DAY),
    ]

    const insights = build(rows)

    expect(insights.health.activePeople).toBe(4)
    expect(insights.health.atRiskPeople).toBe(1)
    expect(insights.health.paidPeople).toBe(1)
    expect(insights.peopleBySegment.champions.map((person) => person.id)).toContain("champion")
    expect(insights.peopleBySegment.slipping.map((person) => person.id)).toEqual(["slipping"])
    expect(insights.peopleBySegment.unactivated.map((person) => person.id)).toEqual(["shopper"])
    expect(insights.peopleBySegment.new.map((person) => person.id)).toEqual(["new"])
    expect(insights.identity.identifiedPeople).toBe(4)
    expect(insights.identity.usesUserIds).toBe(true)
    expect(insights.engagement.repeatPeople).toBe(3)
    expect(insights.engagement.oneSessionPeople).toBe(1)
    expect(insights.engagement.topRepeatActions.map((action) => action.name)).toContain("invite")
  })

  it("marks new versus returning from the previous window", () => {
    const rows = [
      event("p1", "returning", NOW - 10 * DAY),
      event("p1", "new", NOW - 3 * DAY),
    ]
    const insights = build(rows, {
      windowDays: 30,
      previousPersonKeys: new Set(["p1:u:returning"]),
    })

    expect(insights.health.newPeople).toBe(1)
    expect(insights.health.returningPeople).toBe(1)
  })

  it("builds week 0/1/2/4/8 retention and leaves unmeasurable weeks empty", () => {
    const cohortStart = NOW - 70 * DAY
    const rows = []
    for (let i = 0; i < 6; i += 1) {
      const userId = `cohort-${i}`
      rows.push(event("p1", userId, cohortStart, { name: "signup", kind: "custom" }))
      rows.push(event("p1", userId, cohortStart + 7 * DAY, { sessionId: `${userId}-w1` }))
      rows.push(event("p1", userId, cohortStart + 14 * DAY, { sessionId: `${userId}-w2` }))
      rows.push(event("p1", userId, cohortStart + 28 * DAY, { sessionId: `${userId}-w4` }))
      rows.push(event("p1", userId, cohortStart + 56 * DAY, { sessionId: `${userId}-w8` }))
    }
    // A recent cohort cannot have week 2 yet.
    rows.push(event("p1", "recent", NOW - 10 * DAY, { name: "signup", kind: "custom" }))

    const insights = build(rows)
    const oldCohort = insights.cohorts.find((cohort) => cohort.size === 6)
    expect(oldCohort).toBeDefined()
    expect(oldCohort?.retention).toEqual([1, 1, 1, 1, 1])
    expect(insights.cohortBasis).toBe("signup")

    const recent = insights.cohorts.find((cohort) => cohort.size === 1)
    expect(recent?.retention[0]).toBe(1)
    expect(recent?.retention[2]).toBeNull()
    expect(recent?.retention[4]).toBeNull()
  })

  it("finds the early action that predicts retention and names the churn diagnosis", () => {
    const rows = []
    for (let i = 0; i < 6; i += 1) {
      const userId = `activated-${i}`
      rows.push(event("p1", userId, NOW - 60 * DAY, { name: "signup", kind: "custom" }))
      rows.push(event("p1", userId, NOW - 60 * DAY + 60 * 60 * 1000, {
        name: "create_report",
        kind: "custom",
        sessionId: `${userId}-a`,
      }))
      rows.push(event("p1", userId, NOW - 5 * DAY, { sessionId: `${userId}-b` }))
    }
    for (let i = 0; i < 6; i += 1) {
      const userId = `dropped-${i}`
      rows.push(event("p1", userId, NOW - 60 * DAY, { name: "signup", kind: "custom" }))
      rows.push(event("p1", userId, NOW - 50 * DAY, { sessionId: `${userId}-a` }))
    }

    const insights = build(rows)

    expect(insights.activation?.action).toBe("create_report")
    expect(insights.activation?.rateWith).toBe(1)
    expect(insights.activation?.rateWithout).toBe(0)
    expect(insights.activation?.sampleWith).toBe(6)
    expect(insights.activation?.sampleWithout).toBe(6)
    expect(insights.insights.map((insight) => insight.id)).toContain("churn-diagnosis")
    expect(insights.insights.map((insight) => insight.id)).toContain("activation-correlation")
    expect(insights.health.activationRate).toBe(0.5)
  })

  it("reports rage clicks, form abandonment and low-adoption actions", () => {
    const rows = []
    for (let i = 0; i < 21; i += 1) {
      rows.push(event("p1", `person-${i}`, NOW - 3 * DAY, { path: "/", sessionId: `s-${i}` }))
    }
    rows.push(
      event("p1", "person-0", NOW - 2 * DAY, { path: "/checkout", sessionId: "checkout-1", rageClick: true }),
      event("p1", "person-1", NOW - 2 * DAY, { path: "/checkout", sessionId: "checkout-2", rageClick: true }),
      event("p1", "person-2", NOW - 2 * DAY, { path: "/checkout", sessionId: "checkout-3", deadClick: true }),
      event("p1", "person-3", NOW - 2 * DAY, { path: "/signup", sessionId: "form-1", form: { id: "signup", status: "start" } }),
      event("p1", "person-4", NOW - 2 * DAY, { path: "/signup", sessionId: "form-2", form: { id: "signup", status: "abandon" } }),
      event("p1", "person-5", NOW - 2 * DAY, { path: "/signup", sessionId: "form-3", form: { id: "signup", status: "error" } }),
      event("p1", "person-0", NOW - 1 * DAY, { name: "rare_action", kind: "custom", sessionId: "rare" }),
    )

    const insights = build(rows)

    expect(insights.friction.rageClicks[0]?.path).toBe("/checkout")
    expect(insights.friction.rageClicks[0]?.count).toBe(2)
    expect(insights.friction.deadClicks[0]?.count).toBe(1)
    expect(insights.friction.forms[0]?.form).toBe("signup")
    expect(insights.friction.forms[0]?.abandoned).toBe(1)
    expect(insights.friction.forms[0]?.errors).toBe(1)
    expect(insights.friction.lowAdoption[0]?.name).toBe("rare_action")
  })

  it("only names a mobile retention gap when both groups have a real sample", () => {
    const rows = []
    for (let i = 0; i < 6; i += 1) {
      const mobile = `mobile-${i}`
      rows.push(event("p1", mobile, NOW - 30 * DAY, { device: "mobile", sessionId: `${mobile}-a` }))
      // Mobile: only one of six returns after week 2.
      if (i === 0) rows.push(event("p1", mobile, NOW - 2 * DAY, { device: "mobile", sessionId: `${mobile}-b` }))
      const desktop = `desktop-${i}`
      rows.push(event("p1", desktop, NOW - 30 * DAY, { device: "desktop", sessionId: `${desktop}-a` }))
      rows.push(event("p1", desktop, NOW - 2 * DAY, { device: "desktop", sessionId: `${desktop}-b` }))
    }

    const insights = build(rows)
    const mobile = insights.friction.retentionByDevice.find((row) => row.device === "mobile")
    const desktop = insights.friction.retentionByDevice.find((row) => row.device === "desktop")
    expect(mobile?.week2Retention).toBeCloseTo(1 / 6)
    expect(desktop?.week2Retention).toBe(1)
    expect(insights.insights.map((insight) => insight.id)).toContain("mobile-retention-gap")
  })
})
