import { describe, expect, it } from "vitest"

import { emptyProductSummary, type ProductSummary } from "./summary"
import {
  ANALYTICS_CHAT_CREDITS,
  ANALYTICS_CHAT_MODEL,
  analyticsStarterQuestions,
  analyticsTeamSnapshotLabel,
} from "./team-chat"

function summaryWith(overrides: Partial<ProductSummary>): ProductSummary {
  return { ...emptyProductSummary(30), ...overrides }
}

describe("analytics team contract", () => {
  it("pins the model and the price", () => {
    expect(ANALYTICS_CHAT_MODEL).toBe("openrouter/free")
    expect(ANALYTICS_CHAT_CREDITS).toBe(20)
  })

  it("labels the drawer with the site and the window", () => {
    expect(analyticsTeamSnapshotLabel("study.atai.ink", 30)).toBe("study.atai.ink · 30d")
    expect(analyticsTeamSnapshotLabel(null, 7)).toBe("this site · 7d")
  })
})

describe("analyticsStarterQuestions", () => {
  it("asks about the live window: the pressed control, the exit page, the source", () => {
    const summary = summaryWith({
      engagement: {
        ...emptyProductSummary(30).engagement,
        topRageTargets: [{ label: "Try again", path: "/troubleshooting/layout-breaks-on-mobile", count: 7 }],
      },
      topPages: [
        { path: "/", views: 10, visitors: 8, exits: 1 },
        { path: "/courses/1", views: 10, visitors: 8, exits: 5 },
      ],
      referrerUrls: [{ host: "google.com", url: "https://google.com/", sessions: 3, visitors: 3 }],
    })

    const questions = analyticsStarterQuestions(summary).map((starter) => starter.question)

    expect(questions[0]).toContain("Try again")
    expect(questions[0]).toContain("/troubleshooting/layout-breaks-on-mobile")
    expect(questions[1]).toBe("Why do visits end on /courses/1?")
    expect(questions[2]).toContain("visits come from")
    expect(questions).toContain("What do these numbers actually mean?")
    expect(questions.length).toBeLessThanOrEqual(4)
  })

  it("still offers three starters in a quiet window", () => {
    const questions = analyticsStarterQuestions(emptyProductSummary(7))
    expect(questions.length).toBeGreaterThanOrEqual(3)
    expect(questions.map((starter) => starter.id)).toContain("meaning")
  })
})
