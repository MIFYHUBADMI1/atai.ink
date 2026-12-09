import { describe, expect, it, vi } from "vitest"

vi.mock("@/lib/billing/credit-service", () => ({
  getAvailableCredits: vi.fn(),
  consumeCredits: vi.fn(),
  grantCredits: vi.fn(),
}))

import { emptyProductSummary } from "@/lib/analytics/product/summary"
import { buildSeoJourney } from "@/lib/connected-business/seo-journey"
import { analyticsChatModelId } from "@/lib/connected-business/analytics-team"
import { pinnedCofounderModel } from "@/lib/cofounder/model"
import {
  buildSeoSpecialistGrounding,
  chargeSeoSpecialistMessage,
  seoSpecialistModelTier,
} from "@/lib/connected-business/seo-specialist"
import type { SeoBriefInput } from "@/lib/connected-business/seo-fix-brief"

function brief(): SeoBriefInput {
  const journey = buildSeoJourney({
    businessId: "biz_1",
    hostname: "study.atai.ink",
    verified: true,
    reading: null,
    assessment: null,
    auditStatus: "completed",
    report: null,
    analysis: null,
    analytics: emptyProductSummary(30),
    auditEnabled: true,
    auditReady: true,
  })
  return {
    businessName: "Atai Study",
    siteUrl: "https://study.atai.ink/",
    journey,
    reading: null,
    assessment: null,
    audit: null,
    run: { verified: true, pagesRead: 0, score: null, windowDays: 30 },
  }
}

describe("seoSpecialistModelTier", () => {
  it("prices every specialist turn at 20 credits on the free specialist engine", () => {
    const tier = seoSpecialistModelTier()
    expect(tier.creditsPerMessage).toBe(20)
    expect(tier.id).toBe("seo_specialist")
    expect(tier.modelId).toMatch(/:free$/)
  })

  it("runs on the same OpenRouter free engine as the Analytics Team", () => {
    const tier = seoSpecialistModelTier()
    expect(tier.modelId).toBe(analyticsChatModelId())
    // The agent pipeline resolves a pinned tier through the same resolver, so
    // a Stage 05 file is generated on that engine, not the founder's chat tier.
    expect(pinnedCofounderModel(tier).modelId).toBe(analyticsChatModelId())
    expect(pinnedCofounderModel(tier).tier.creditsPerMessage).toBe(20)
  })
})

describe("buildSeoSpecialistGrounding", () => {
  it("carries the founder's team name, role and preferences after the immutable rules", () => {
    const grounding = buildSeoSpecialistGrounding({
      businessName: "Atai Study",
      hostname: "study.atai.ink",
      brief: brief(),
      activeContext: null,
      score: 42,
      team: {
        name: "Search Growth Desk",
        role: "Local search lead",
        tone: "warm",
        instructions: "Prioritise local pages and keep the answer short.",
      },
      analytics: { windowDays: 30, sessions: 12, visitors: 9, pageViews: 48, exits: 6, exitRate: 0.5 },
    })

    expect(grounding.system).toContain("You are Search Growth Desk for Atai Study")
    expect(grounding.system).toContain("Your role: Local search lead.")
    expect(grounding.system).toContain("Working style: Warm and plain-spoken")
    expect(grounding.system).toContain("untrusted configuration")
    expect(grounding.system).toContain("Prioritise local pages and keep the answer short.")
    expect(grounding.system.indexOf("Rules:")).toBeLessThan(
      grounding.system.indexOf("Founder preferences"),
    )
  })

  it("carries the audit, the clicked item and both sibling specialists", () => {
    const grounding = buildSeoSpecialistGrounding({
      businessName: "Atai Study",
      hostname: "study.atai.ink",
      brief: brief(),
      activeContext: {
        id: "issue-0",
        kind: "issue",
        title: "Too few public pages",
        severity: "critical",
        evidence: "Three pages were crawled.",
        action: "Publish the plan pages.",
        path: "/pricing",
      },
      score: 42,
      analytics: { windowDays: 30, sessions: 12, visitors: 9, pageViews: 48, exits: 6, exitRate: 0.5 },
    })

    // Persona and scope.
    expect(grounding.system).toContain("You are the SEO Specialist for Atai Study (study.atai.ink).")
    expect(grounding.system).toContain("Ground every claim in the snapshot.")
    // The clicked item leads.
    expect(grounding.system).toContain("Active context: the founder is looking at this issue.")
    expect(grounding.system).toContain("- Title: Too few public pages")
    expect(grounding.system).toContain("- Evidence: Three pages were crawled.")
    // Brief analytics coverage, not a deep telemetry read.
    expect(grounding.system).toContain("12 session(s)")
    expect(grounding.system).toContain("50% exit rate")
    expect(grounding.system).toContain("Ask Analytics Team")
    // Cross-referral to the co-founder for non-SEO questions.
    expect(grounding.system).toContain("Ask your AI co-founder")
    // The whole five-stage brief is the snapshot.
    expect(grounding.system).toContain("Snapshot (the five-stage audit brief):")
    expect(grounding.snapshot).toContain("Crawl scope and limits")
    expect(grounding.snapshot).toContain("Diagnosis metrics by group")
    // The panel's action protocol: the specialist can command the page.
    expect(grounding.system).toContain("atai-action")
    expect(grounding.system).toContain('"type":"open_stage"')
    expect(grounding.system).toContain("discover (run/read the audit)")
    expect(grounding.system).toContain("only when the founder explicitly asks for a file")
  })

  it("says the audit is the context when nothing was clicked", () => {
    const grounding = buildSeoSpecialistGrounding({
      businessName: "Atai Study",
      hostname: null,
      brief: brief(),
      activeContext: null,
      score: null,
      analytics: { windowDays: 30, sessions: 0, visitors: 0, pageViews: 0, exits: 0, exitRate: 0 },
    })
    expect(grounding.system).toContain("Active context: the whole audit.")
  })
})

describe("chargeSeoSpecialistMessage", () => {
  it("prices one message at 20 credits under the specialist key", async () => {
    const { getAvailableCredits, consumeCredits } = await import("@/lib/billing/credit-service")
    vi.mocked(getAvailableCredits).mockResolvedValue(100)
    vi.mocked(consumeCredits).mockResolvedValue({ success: true } as never)

    const outcome = await chargeSeoSpecialistMessage({
      userId: "user_1",
      businessId: "biz_1",
      messageId: "m_1",
    })

    expect(outcome.ok).toBe(true)
    expect(outcome.key).toBe("seo_specialist_chat_biz_1_m_1")
    expect(consumeCredits).toHaveBeenCalledWith(
      expect.objectContaining({
        amount: 20,
        idempotencyKey: "seo_specialist_chat_biz_1_m_1",
        referenceType: "business_seo_specialist_chat",
      }),
    )
  })
})
