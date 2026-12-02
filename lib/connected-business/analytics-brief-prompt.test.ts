import { describe, expect, it } from "vitest"

import type { ProductFunnel } from "@/lib/analytics/product/insights"
import { emptyProductSummary, type ProductSummary } from "@/lib/analytics/product/summary"

import {
  ANALYTICS_BRIEF_COOLDOWN_MS,
  readAnalyticsBriefPrompt,
  recordAnalyticsBriefPrompt,
  shouldPromptAnalyticsBrief,
} from "./analytics-brief-prompt"

function fakeStore() {
  const map = new Map<string, string>()
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => void map.set(key, value),
    removeItem: (key: string) => void map.delete(key),
  }
}

const quietFunnel: ProductFunnel = {
  steps: [
    { index: 0, label: "page:/", reached: 40, conversionRate: 1, dropped: 0, dropOffRate: 0 },
    { index: 1, label: "event:signup", reached: 30, conversionRate: 0.75, dropped: 10, dropOffRate: 0.25 },
  ],
  overallConversionRate: 0.75,
  scope: "session",
  sampled: false,
}

function summaryWith(overrides: Partial<ProductSummary> = {}): ProductSummary {
  return {
    ...emptyProductSummary(30),
    sessions: 40,
    visitors: 30,
    totalEvents: 120,
    pageViews: 90,
    ...overrides,
  }
}

const friction = summaryWith({
  engagement: {
    ...emptyProductSummary(30).engagement,
    rageClicks: 5,
    topRageTargets: [{ label: "Try again", path: "/checkout", count: 5 }],
  },
})

describe("shouldPromptAnalyticsBrief", () => {
  it("never prompts without events", () => {
    expect(shouldPromptAnalyticsBrief({ summary: emptyProductSummary(30), funnel: quietFunnel })).toBe(false)
  })

  it("never prompts when nothing is actionable", () => {
    expect(shouldPromptAnalyticsBrief({ summary: summaryWith(), funnel: quietFunnel })).toBe(false)
  })

  it("prompts when there is traffic and a friction point", () => {
    expect(shouldPromptAnalyticsBrief({ summary: friction, funnel: quietFunnel })).toBe(true)
  })

  it("stays quiet for seven days after either answer", () => {
    const now = 1_700_000_000_000

    expect(
      shouldPromptAnalyticsBrief({
        summary: friction,
        funnel: quietFunnel,
        lastPromptedAt: now,
        now: now + ANALYTICS_BRIEF_COOLDOWN_MS - 1,
      }),
    ).toBe(false)
    expect(
      shouldPromptAnalyticsBrief({
        summary: friction,
        funnel: quietFunnel,
        lastPromptedAt: now,
        now: now + ANALYTICS_BRIEF_COOLDOWN_MS,
      }),
    ).toBe(true)
  })
})

describe("the prompt record", () => {
  it("is written by dismissing and by downloading", () => {
    const store = fakeStore()
    const now = 1_700_000_000_000

    recordAnalyticsBriefPrompt("biz_1", "dismissed", store, now)
    expect(readAnalyticsBriefPrompt("biz_1", store)).toBe(now)

    recordAnalyticsBriefPrompt("biz_1", "downloaded", store, now + 5_000)
    expect(readAnalyticsBriefPrompt("biz_1", store)).toBe(now + 5_000)
  })

  it("keeps each business separate", () => {
    const store = fakeStore()
    recordAnalyticsBriefPrompt("biz_1", "downloaded", store, 1_000)

    expect(readAnalyticsBriefPrompt("biz_2", store)).toBeNull()
  })

  it("a downloaded brief counts as answered", () => {
    const store = fakeStore()
    const now = 1_700_000_000_000
    recordAnalyticsBriefPrompt("biz_1", "downloaded", store, now)

    expect(
      shouldPromptAnalyticsBrief({
        summary: friction,
        funnel: quietFunnel,
        lastPromptedAt: readAnalyticsBriefPrompt("biz_1", store),
        now: now + 60_000,
      }),
    ).toBe(false)
  })

  it("ignores a corrupt record instead of throwing", () => {
    const store = fakeStore()
    store.setItem("atai:analytics-brief:biz_1", "{not json")

    expect(readAnalyticsBriefPrompt("biz_1", store)).toBeNull()
  })

  it("does nothing without a store", () => {
    expect(readAnalyticsBriefPrompt("biz_1", null)).toBeNull()
    expect(() => recordAnalyticsBriefPrompt("biz_1", "dismissed", null)).not.toThrow()
  })
})
