import { describe, expect, it } from "vitest"

import type { ProductFunnel } from "@/lib/analytics/product/insights"
import { emptyProductSummary, type ProductSummary } from "@/lib/analytics/product/summary"

import {
  ANALYTICS_BRIEF_COOLDOWN_MS,
  analyticsBriefPromptKey,
  hasSevereAnalyticsSignal,
  readAnalyticsBriefPrompt,
  recordBriefDismissed,
  recordBriefDownloaded,
  shouldPromptAnalyticsBrief,
} from "./analytics-brief-prompt"

function fakeStore() {
  const map = new Map<string, string>()
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => void map.set(key, value),
    removeItem: (key: string) => void map.delete(key),
    raw: (key: string) => map.get(key),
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

const rage = summaryWith({
  engagement: {
    ...emptyProductSummary(30).engagement,
    rageClicks: 1,
    topRageTargets: [{ label: "Try again", path: "/checkout", count: 1 }],
  },
})

const softOnly = summaryWith({
  forms: [{ id: "checkout", started: 10, submitted: 3, abandoned: 7, errors: 1, completionRate: 0.3 }],
})

describe("the storage record", () => {
  it("is keyed by business id", () => {
    expect(analyticsBriefPromptKey("biz_1")).toBe("analytics_fix_brief_downloaded_biz_1")
  })

  it("stores an ISO timestamp for a download and for a dismissal", () => {
    const store = fakeStore()
    const now = 1_700_000_000_000

    recordBriefDismissed("biz_1", store, now)
    expect(store.raw(analyticsBriefPromptKey("biz_1"))).toBe(new Date(now).toISOString())
    expect(readAnalyticsBriefPrompt("biz_1", store)).toBe(now)

    recordBriefDownloaded("biz_1", store, now + 5_000)
    expect(readAnalyticsBriefPrompt("biz_1", store)).toBe(now + 5_000)
  })

  it("keeps each business separate", () => {
    const store = fakeStore()
    recordBriefDownloaded("biz_1", store, 1_000)
    expect(readAnalyticsBriefPrompt("biz_2", store)).toBeNull()
  })

  it("ignores a corrupt record instead of throwing", () => {
    const store = fakeStore()
    store.setItem(analyticsBriefPromptKey("biz_1"), "not-a-date")
    expect(readAnalyticsBriefPrompt("biz_1", store)).toBeNull()
  })

  it("does nothing without a store", () => {
    expect(readAnalyticsBriefPrompt("biz_1", null)).toBeNull()
    expect(() => recordBriefDismissed("biz_1", null)).not.toThrow()
  })
})

describe("hasSevereAnalyticsSignal", () => {
  it("fires on any rage click", () => {
    expect(hasSevereAnalyticsSignal({ summary: rage, funnel: quietFunnel })).toBe(true)
  })

  it("needs five dead clicks", () => {
    const four = summaryWith({
      engagement: { ...emptyProductSummary(30).engagement, deadClicks: 4 },
    })
    const five = summaryWith({
      engagement: { ...emptyProductSummary(30).engagement, deadClicks: 5 },
    })
    expect(hasSevereAnalyticsSignal({ summary: four, funnel: quietFunnel })).toBe(false)
    expect(hasSevereAnalyticsSignal({ summary: five, funnel: quietFunnel })).toBe(true)
  })

  it("fires on a page that ends 40% of its visits, with volume behind it", () => {
    const leaky = summaryWith({ topPages: [{ path: "/pricing", views: 20, visitors: 10, exits: 8 }] })
    const quiet = summaryWith({ topPages: [{ path: "/pricing", views: 20, visitors: 10, exits: 3 }] })
    expect(hasSevereAnalyticsSignal({ summary: leaky, funnel: quietFunnel })).toBe(true)
    expect(hasSevereAnalyticsSignal({ summary: quiet, funnel: quietFunnel })).toBe(false)
  })

  it("fires on a funnel step that loses 30% of a real sample", () => {
    const leaky: ProductFunnel = {
      ...quietFunnel,
      steps: [
        { index: 0, label: "page:/", reached: 40, conversionRate: 1, dropped: 0, dropOffRate: 0 },
        { index: 1, label: "page:/checkout", reached: 26, conversionRate: 0.65, dropped: 14, dropOffRate: 0.35 },
      ],
    }
    const thin: ProductFunnel = {
      ...quietFunnel,
      steps: [
        { index: 0, label: "page:/", reached: 3, conversionRate: 1, dropped: 0, dropOffRate: 0 },
        { index: 1, label: "page:/checkout", reached: 1, conversionRate: 0.33, dropped: 2, dropOffRate: 0.67 },
      ],
    }
    expect(hasSevereAnalyticsSignal({ summary: summaryWith(), funnel: leaky })).toBe(true)
    expect(hasSevereAnalyticsSignal({ summary: summaryWith(), funnel: thin })).toBe(false)
  })
})

describe("shouldPromptAnalyticsBrief", () => {
  it("never prompts without events", () => {
    expect(shouldPromptAnalyticsBrief({ summary: emptyProductSummary(30), funnel: quietFunnel })).toBe(false)
  })

  it("does not prompt for a soft-only finding", () => {
    expect(shouldPromptAnalyticsBrief({ summary: softOnly, funnel: quietFunnel })).toBe(false)
  })

  it("prompts when a severe signal meets a quiet cooldown", () => {
    expect(shouldPromptAnalyticsBrief({ summary: rage, funnel: quietFunnel })).toBe(true)
  })

  it("stays quiet for seven days after either answer", () => {
    const now = 1_700_000_000_000
    expect(
      shouldPromptAnalyticsBrief({
        summary: rage,
        funnel: quietFunnel,
        lastPromptedAt: now,
        now: now + ANALYTICS_BRIEF_COOLDOWN_MS - 1,
      }),
    ).toBe(false)
    expect(
      shouldPromptAnalyticsBrief({
        summary: rage,
        funnel: quietFunnel,
        lastPromptedAt: now,
        now: now + ANALYTICS_BRIEF_COOLDOWN_MS,
      }),
    ).toBe(true)
  })

  it("a downloaded brief counts as answered", () => {
    const store = fakeStore()
    const now = 1_700_000_000_000
    recordBriefDownloaded("biz_1", store, now)

    expect(
      shouldPromptAnalyticsBrief({
        summary: rage,
        funnel: quietFunnel,
        lastPromptedAt: readAnalyticsBriefPrompt("biz_1", store),
        now: now + 60_000,
      }),
    ).toBe(false)
  })
})
