import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  getAvailableCredits: vi.fn(),
  consumeCredits: vi.fn(),
  grantCredits: vi.fn(),
}))

vi.mock("@/lib/billing/credit-service", () => ({
  getAvailableCredits: mocks.getAvailableCredits,
  consumeCredits: mocks.consumeCredits,
  grantCredits: mocks.grantCredits,
}))

import { emptyProductSummary } from "@/lib/analytics/product/summary"
import {
  analyticsChatModelId,
  buildAnalyticsTeamGrounding,
  chargeAnalyticsTeamMessage,
  refundAnalyticsTeamMessage,
} from "./analytics-team"

const summary = {
  ...emptyProductSummary(30),
  sessions: 6,
  visitors: 5,
  pageViews: 24,
  pagesPerSession: 4,
  bounceRate: 0.5,
  engagement: {
    ...emptyProductSummary(30).engagement,
    rageClicks: 7,
    topRageTargets: [{ label: "Try again", path: "/troubleshooting/layout-breaks-on-mobile", count: 7 }],
  },
}

describe("buildAnalyticsTeamGrounding", () => {
  it("carries the brief and the confidence, and no identifiers", () => {
    const grounding = buildAnalyticsTeamGrounding({
      businessName: "Study",
      hostname: "study.atai.ink",
      windowDays: 30,
      summary,
      briefUrl: "/api/businesses/biz_1/analytics/brief?windowDays=30",
    })

    expect(grounding.system).toContain("Analytics Team")
    expect(grounding.system).toContain("study.atai.ink")
    expect(grounding.system).toContain("Confidence for this window: Early data preview")
    expect(grounding.system).toContain("Snapshot (aggregate, PII-free)")
    expect(grounding.system).toContain("atai-action")
    expect(grounding.system).toContain('"type":"set_window"')
    expect(grounding.system).toContain("Never emit an action the founder did not ask for")
    expect(grounding.brief).toContain("Sessions: 6")
    expect(grounding.system).toContain("Try again")

    expect(grounding.system).not.toMatch(/visitorId|userId|sessionId/)
    expect(grounding.system).not.toContain("@")
  })

  it("teaches the download handoff with the exact link", () => {
    const grounding = buildAnalyticsTeamGrounding({
      businessName: "Study",
      hostname: "study.atai.ink",
      windowDays: 30,
      summary,
      briefUrl: "/api/businesses/biz_1/analytics/brief?windowDays=30",
    })

    expect(grounding.system).toContain("[Download the fix brief](/api/businesses/biz_1/analytics/brief?windowDays=30)")
    expect(grounding.system).toContain("AI coding agent")
    expect(grounding.system).toContain("never invent")
  })

  it("carries the founder's team name, role and preferences after the immutable rules", () => {
    const grounding = buildAnalyticsTeamGrounding({
      businessName: "Study",
      hostname: "study.atai.ink",
      windowDays: 30,
      summary,
      team: {
        name: "Growth Data Desk",
        role: "Retention analyst",
        tone: "coaching",
        instructions: "Focus on activation and the first-week experience.",
      },
    })

    expect(grounding.system).toContain("You are Growth Data Desk for Study")
    expect(grounding.system).toContain("Your role: Retention analyst.")
    expect(grounding.system).toContain("Working style: Coaching")
    expect(grounding.system).toContain("untrusted configuration")
    expect(grounding.system).toContain("Focus on activation and the first-week experience.")
    expect(grounding.system.indexOf("Rules:")).toBeLessThan(
      grounding.system.indexOf("Founder preferences"),
    )
    expect(grounding.system).not.toMatch(/visitorId|userId|sessionId/)
  })

  it("points wider business questions at the co-founder", () => {
    const grounding = buildAnalyticsTeamGrounding({
      businessName: "Study",
      hostname: null,
      windowDays: 7,
      summary,
    })

    expect(grounding.system).toContain("Ask your AI co-founder")
  })
})

describe("analyticsChatModelId", () => {
  afterEach(() => {
    delete process.env.OPENROUTER_FREE_MODEL
  })

  it("never sends the policy label to the provider", () => {
    delete process.env.OPENROUTER_FREE_MODEL
    expect(analyticsChatModelId()).not.toBe("openrouter/free")
    expect(analyticsChatModelId()).toMatch(/:free$/)
  })

  it("honours a deployment free-model override", () => {
    process.env.OPENROUTER_FREE_MODEL = "google/gemma-free:free"
    expect(analyticsChatModelId()).toBe("google/gemma-free:free")
    delete process.env.OPENROUTER_FREE_MODEL
  })
})

describe("chargeAnalyticsTeamMessage", () => {
  beforeEach(() => vi.clearAllMocks())

  it("refuses below 20 credits without touching the ledger", async () => {
    mocks.getAvailableCredits.mockResolvedValue(19)

    const result = await chargeAnalyticsTeamMessage({ userId: "user_1", businessId: "biz_1", messageId: "msg_1" })

    expect(result.ok).toBe(false)
    expect(result.available).toBe(19)
    expect(mocks.consumeCredits).not.toHaveBeenCalled()
  })

  it("deducts exactly 20 once per message id", async () => {
    mocks.getAvailableCredits.mockResolvedValue(100)
    mocks.consumeCredits.mockResolvedValue({ success: true })

    const result = await chargeAnalyticsTeamMessage({ userId: "user_1", businessId: "biz_1", messageId: "msg_1" })

    expect(result.ok).toBe(true)
    expect(result.key).toBe("analytics_chat_biz_1_msg_1")
    expect(mocks.consumeCredits).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: "user_1",
        amount: 20,
        idempotencyKey: "analytics_chat_biz_1_msg_1",
        referenceType: "business_analytics_chat",
        referenceId: "biz_1",
      }),
    )
  })

  it("refunds with a derived key", async () => {
    mocks.grantCredits.mockResolvedValue({ success: true })

    await refundAnalyticsTeamMessage({ userId: "user_1", businessId: "biz_1", chargeKey: "analytics_chat_biz_1_msg_1" })

    expect(mocks.grantCredits).toHaveBeenCalledWith(
      expect.objectContaining({ amount: 20, idempotencyKey: "analytics_chat_biz_1_msg_1_refund" }),
    )
  })
})
