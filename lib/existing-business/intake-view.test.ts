import { describe, expect, it } from "vitest"

import {
  HARD_STALE_RUN_MS,
  ZOMBIE_RUN_MS,
  completeAssessmentResult,
  completeIntakeView,
  intakeApiFor,
  intakeRunState,
} from "./intake-view"

describe("completeIntakeView", () => {
  it("turns an empty payload into a full, renderable view", () => {
    const view = completeIntakeView({})

    expect(view.startingPoint).toBe("from_scratch")
    expect(view.objectives).toEqual([])
    expect(view.overall).toBe("pending")
    expect(view.website).toEqual({ submitted: false, analyzed: false, status: "skipped" })
    expect(view.claim).toEqual({ state: "unclaimed" })
    expect(view.domain).toEqual({ records: [], verified: false })
    expect(view.connection).toEqual({ status: "not_connected", label: "Not connected" })
    expect(view.assessment).toEqual({ status: "pending" })
  })

  it("fills a partial assessment result so the report never reads undefined", () => {
    const view = completeIntakeView({
      assessment: { status: "completed", result: { understanding: "A bakery." } },
    })

    const result = view.assessment.result
    expect(result?.understanding).toBe("A bakery.")
    expect(result?.strengths).toEqual([])
    expect(result?.priorities).toEqual([])
    expect(result?.actionPlan).toEqual([])
    expect(result?.evidence).toEqual({
      websiteAnalysed: false,
      pagesCrawled: 0,
      ownerDescription: false,
      domainVerified: false,
    })
  })

  it("coerces unknown statuses to the neutral value instead of crashing the rail", () => {
    const view = completeIntakeView({
      overall: "not-a-status",
      website: { status: "also-not-a-status" },
      connection: { status: "weird", label: 42 },
    })

    expect(view.overall).toBe("pending")
    expect(view.website.status).toBe("skipped")
    expect(view.connection.status).toBe("not_connected")
    expect(view.connection.label).toBe("Not connected")
  })

  it("drops malformed objectives and domain rows but keeps valid ones", () => {
    const view = completeIntakeView({
      objectives: [{ id: "sales", label: "Sell online" }, { label: "no id" }, "nope"],
      domain: {
        records: [{ id: "d1", hostname: "bakery.example" }, { hostname: "no-id.example" }, null],
      },
    })

    expect(view.objectives).toEqual([{ id: "sales", label: "Sell online" }])
    expect(view.domain.records).toHaveLength(1)
    expect(view.domain.records[0].id).toBe("d1")
  })

  it("is idempotent on a complete view", () => {
    const complete = completeIntakeView({
      startingPoint: "existing_business",
      displayName: "Corner Bakery",
      objectives: [{ id: "sales", label: "Sell online" }],
      overall: "completed",
      website: { submitted: true, analyzed: true, url: "https://bakery.example", pagesCrawled: 3, status: "completed" },
      claim: { state: "yours", hostname: "bakery.example" },
      domain: { hostname: "bakery.example", records: [], verified: true },
      connection: { status: "verified", label: "Connected", firstSeenAt: 1, lastSeenAt: 2 },
      assessment: {
        status: "completed",
        generatedAt: 5,
        result: {
          generatedAt: 5,
          evidence: { websiteAnalysed: true, pagesCrawled: 3, ownerDescription: true, domainVerified: true },
          understanding: "A bakery.",
          currentPosition: "No ordering.",
          strengths: [],
          challenges: [],
          growthOpportunities: [],
          technicalOpportunities: [],
          marketingOpportunities: [],
          priorities: [],
          actionPlan: [],
          openQuestions: [],
        },
      },
    })

    expect(completeIntakeView(complete)).toEqual(complete)
  })
})

describe("completeAssessmentResult", () => {
  it("returns undefined for a non-object", () => {
    expect(completeAssessmentResult(null)).toBeUndefined()
    expect(completeAssessmentResult("nope")).toBeUndefined()
    expect(completeAssessmentResult([])).toBeUndefined()
  })

  it("normalises malformed item rows so the report cannot throw on them", () => {
    const result = completeAssessmentResult({
      priorities: [
        null,
        { title: { unexpected: "object" }, priority: "later" },
        {
          title: "Fix the checkout",
          priority: "immediate",
          executableNow: true,
          needs: "a developer",
        },
      ],
      strengths: [
        { title: 42, detail: { unexpected: "object" }, basis: "not-a-basis" },
        { title: "Clear pricing", detail: "It is easy to compare.", basis: "observed" },
      ],
      actionPlan: [
        { horizon: "immediate", items: ["Ship the fix", 42, null] },
        { horizon: "someday", items: ["Ignored"] },
        null,
      ],
      openQuestions: ["Who buys first?", 7, null],
    })

    expect(result?.priorities).toEqual([
      {
        title: "Fix the checkout",
        explanation: "",
        whyItMatters: "",
        expectedOutcome: "",
        priority: "immediate",
        ataiSection: "",
        route: "",
        executableNow: true,
        needs: "a developer",
      },
    ])
    expect(result?.strengths).toEqual([
      {
        title: "Clear pricing",
        detail: "It is easy to compare.",
        basis: "observed",
      },
    ])
    expect(result?.actionPlan).toEqual([{ horizon: "immediate", items: ["Ship the fix"] }])
    expect(result?.openQuestions).toEqual(["Who buys first?"])
  })
})

describe("completeIntakeView — engine", () => {
  it("normalises a malformed engine ref before it reaches the UI", () => {
    const view = completeIntakeView({
      assessment: {
        engine: { tierId: 7, tierName: { unexpected: "object" }, modelId: "model-1" },
      },
    })

    expect(view.assessment.engine).toEqual({ tierId: "", tierName: "", modelId: "model-1" })
  })
})

describe("intakeRunState", () => {
  const now = 1_000_000_000

  it("reports nothing in flight when no run is processing", () => {
    expect(intakeRunState(undefined, {}, now)).toEqual({ active: false, stale: false })
    expect(intakeRunState({ status: "completed", at: now - 1 }, {}, now)).toMatchObject({
      active: false,
      stale: false,
    })
  })

  it("treats a fresh claim with no stage yet as active, not stuck", () => {
    expect(intakeRunState({ status: "processing", at: now - 1_000 }, {}, now)).toMatchObject({
      active: true,
      stale: false,
    })
  })

  it("treats a claim that never flipped a stage as stale after the zombie window", () => {
    expect(
      intakeRunState({ status: "processing", at: now - ZOMBIE_RUN_MS - 1_000 }, {}, now),
    ).toMatchObject({ active: false, stale: true })
  })

  it("keeps a claim alive while a stage is still processing", () => {
    expect(
      intakeRunState(
        { status: "processing", at: now - ZOMBIE_RUN_MS - 1_000 },
        { website: "processing" },
        now,
      ),
    ).toMatchObject({ active: true, stale: false })
  })

  it("treats a claim past the run budget as stale even with a stage processing", () => {
    expect(
      intakeRunState(
        { status: "processing", at: now - HARD_STALE_RUN_MS - 1_000 },
        { assessment: "processing" },
        now,
      ),
    ).toMatchObject({ active: false, stale: true })
  })
})

describe("completeIntakeView — run state", () => {
  it("defaults a missing run to not-in-flight", () => {
    expect(completeIntakeView({}).run).toEqual({ active: false, stale: false })
  })

  it("carries an active run through the client adapter", () => {
    expect(completeIntakeView({ run: { active: true, startedAt: 42 } }).run).toEqual({
      active: true,
      stale: false,
      startedAt: 42,
    })
  })
})

describe("intakeApiFor", () => {
  it("uses the project intake endpoint by default", () => {
    expect(intakeApiFor("p1")).toBe("/api/projects/p1/intake")
  })

  it("uses the business intake endpoint on the operate surface", () => {
    expect(intakeApiFor("p1", "/api/businesses/biz_1")).toBe("/api/businesses/biz_1/intake")
  })
})
