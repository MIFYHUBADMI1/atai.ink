import { describe, expect, it } from "vitest"

import { emptyProductSummary, type ProductSummary } from "./summary"
import {
  ANALYTICS_CHAT_CREDITS,
  ANALYTICS_CHAT_MODEL,
  analyticsStarterQuestions,
  analyticsTeamSnapshotLabel,
  buildAnalyticsTeamWorklogSteps,
  compactChatHistory,
  nearestAnalyticsWindow,
  parseAnalyticsTeamActions,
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

describe("buildAnalyticsTeamWorklogSteps", () => {
  it("names the analytics work, never the co-founder's", () => {
    const steps = buildAnalyticsTeamWorklogSteps({
      message: "Why the rage clicks?",
      windowDays: 7,
      hostname: "study.atai.ink",
    })
    const labels = steps.map((step) => step.label).join(" | ")

    expect(labels).toContain("Opening the 7-day window")
    expect(labels).toContain("Reading pages and exits")
    expect(labels).toContain("Checking clicks and scroll depth")
    expect(labels).toContain("Ranking findings by traffic lost")
    expect(steps.at(-1)?.detail).toContain("Why the rage clicks?")
    expect(labels.toLowerCase()).not.toContain("co-founder")
  })
})

describe("compactChatHistory", () => {
  it("keeps the questions and trims long replies", () => {
    const history = compactChatHistory([
      { role: "user", content: "Why the rage clicks?" },
      { role: "assistant", content: "x".repeat(2_000) },
      { role: "user", content: "And the exits?" },
    ])

    expect(history[0]).toEqual({ role: "user", content: "Why the rage clicks?" })
    expect(history[1].content.endsWith("…")).toBe(true)
    expect(history[1].content.length).toBeLessThanOrEqual(401)
    expect(history[2].content).toBe("And the exits?")
  })

  it("never starts the window on an orphaned reply", () => {
    const history = compactChatHistory(
      [
        { role: "user", content: "q1" },
        { role: "assistant", content: "a1" },
        { role: "user", content: "q2" },
        { role: "assistant", content: "a2" },
      ],
      { maxTurns: 3 },
    )
    expect(history[0]).toEqual({ role: "user", content: "q2" })
  })

  it("caps how many turns travel with the next question", () => {
    const many = Array.from({ length: 20 }, (_, index) => ({
      role: "user" as const,
      content: `question ${index}`,
    }))
    const history = compactChatHistory(many)
    expect(history).toHaveLength(8)
    expect(history.at(-1)?.content).toBe("question 19")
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

describe("analytics team page actions", () => {
  it("parses the actions the live bar can perform", () => {
    const { text, actions } = parseAnalyticsTeamActions(
      [
        "Switching the window for you.",
        "```atai-action",
        '{"type":"set_window","days":7}',
        "```",
        "```atai-action",
        '{"type":"refresh"}',
        "```",
        "```atai-action",
        '{"type":"download_csv"}',
        "```",
        "```atai-action",
        '{"type":"copy_fix","text":"<script src=\\"x\\"></script>"}',
        "```",
      ].join("\n"),
    )
    expect(text).toBe("Switching the window for you.")
    expect(actions).toEqual([
      { type: "set_window", days: 7 },
      { type: "refresh" },
      { type: "download_csv" },
      { type: "copy_fix", text: '<script src="x"></script>' },
    ])
  })

  it("drops unknown types and impossible windows", () => {
    const result = parseAnalyticsTeamActions(
      '```atai-action\n{"type":"drop_database"}\n```\n```atai-action\n{"type":"set_window","days":4000}\n```\n```atai-action\n{"type":"set_window","days":"7"}\n```',
    )
    expect(result.actions).toEqual([{ type: "set_window", days: 7 }])
  })

  it("lands a requested window on the nearest one the page offers", () => {
    expect(nearestAnalyticsWindow(14, [7, 30, 90])).toBe(7)
    expect(nearestAnalyticsWindow(80, [7, 30, 90])).toBe(90)
    expect(nearestAnalyticsWindow(30, [])).toBeNull()
  })
})
