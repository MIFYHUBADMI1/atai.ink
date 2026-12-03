import { describe, expect, it } from "vitest"

import { buildOnboardingRoadmap, isRoadmapStepId } from "./onboarding-roadmap"

describe("onboarding roadmap", () => {
  it("is nine ordered steps, with growth as step four", () => {
    const { steps, total } = buildOnboardingRoadmap({ analyticsReady: false })

    expect(total).toBe(9)
    expect(steps.map((step) => step.number)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9])
    expect(steps[0].title).toBe("Onboard your AI agent")
    expect(steps[1].title).toBe("Onboard Atai Analytics")
    expect(steps[2].title).toBe("Run SEO tests & optimizations")
    expect(steps[3].id).toBe("launch")
    expect(steps[3].title).toBe("Grow your visibility and customers")
    expect(steps[3].action).toBe("growth")
  })

  it("starts with the agent step complete and analytics current", () => {
    const roadmap = buildOnboardingRoadmap({ analyticsReady: false })

    expect(roadmap.steps[0].state).toBe("completed")
    expect(roadmap.steps[1].state).toBe("current")
    expect(roadmap.steps[1].action).toBe("analytics")
    expect(roadmap.completed).toBe(1)
    expect(roadmap.currentId).toBe("analytics")
  })

  it("completes analytics only once it is actually ready, then makes SEO current", () => {
    const roadmap = buildOnboardingRoadmap({ analyticsReady: true })

    expect(roadmap.steps[1].state).toBe("completed")
    expect(roadmap.steps[2].state).toBe("current")
    expect(roadmap.steps[2].action).toBe("seo")
    expect(roadmap.completed).toBe(2)
    expect(roadmap.currentId).toBe("seo")
  })

  it("makes the growth step current only after the audit is done", () => {
    const roadmap = buildOnboardingRoadmap({ analyticsReady: true, seoReady: true })

    expect(roadmap.steps[2].state).toBe("completed")
    expect(roadmap.steps[3].state).toBe("current")
    expect(roadmap.steps[3].action).toBe("growth")
    expect(roadmap.completed).toBe(3)
    expect(roadmap.currentId).toBe("launch")
  })

  it("completes the growth step when a post has been submitted", () => {
    const roadmap = buildOnboardingRoadmap({ analyticsReady: true, seoReady: true, firstPostReady: true })

    expect(roadmap.steps[3].state).toBe("completed")
    expect(roadmap.completed).toBe(4)
    expect(roadmap.currentId).toBeNull()
  })

  it("completes the growth step when a growth package has been bought", () => {
    const roadmap = buildOnboardingRoadmap({ analyticsReady: true, seoReady: true, growthPackageReady: true })

    expect(roadmap.steps[3].state).toBe("completed")
    expect(roadmap.completed).toBe(4)
    expect(roadmap.currentId).toBeNull()
  })

  it("leaves the steps after the growth step as placeholders that never mark themselves done", () => {
    const { steps } = buildOnboardingRoadmap({ analyticsReady: true, seoReady: true, firstPostReady: true })

    for (const step of steps.slice(4)) {
      expect(step.state).toBe("upcoming")
      expect(step.placeholder).toBe(true)
      expect(step.action).toBeUndefined()
    }
  })

  it("honours a step the founder marked complete by hand", () => {
    const roadmap = buildOnboardingRoadmap({ analyticsReady: false, completedStepIds: ["analytics"] })

    expect(roadmap.steps[1].state).toBe("completed")
    expect(roadmap.steps[2].state).toBe("current")
    expect(roadmap.completed).toBe(2)
    expect(roadmap.currentId).toBe("seo")
  })

  it("honours a hand-marked SEO step", () => {
    const roadmap = buildOnboardingRoadmap({
      analyticsReady: true,
      completedStepIds: ["seo"],
    })

    expect(roadmap.steps[2].state).toBe("completed")
    expect(roadmap.steps[3].state).toBe("current")
    expect(roadmap.completed).toBe(3)
  })

  it("honours a hand-marked step four, for a founder who published elsewhere", () => {
    const roadmap = buildOnboardingRoadmap({
      analyticsReady: true,
      seoReady: true,
      completedStepIds: ["launch"],
    })

    expect(roadmap.steps[3].state).toBe("completed")
    expect(roadmap.completed).toBe(4)
    expect(roadmap.currentId).toBeNull()
  })

  it("only accepts known step ids", () => {
    expect(isRoadmapStepId("analytics")).toBe(true)
    expect(isRoadmapStepId("seo")).toBe(true)
    expect(isRoadmapStepId("launch")).toBe(true)
    expect(isRoadmapStepId("made-up-step")).toBe(false)
  })
})
