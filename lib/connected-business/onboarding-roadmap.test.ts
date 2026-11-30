import { describe, expect, it } from "vitest"

import { buildOnboardingRoadmap, isRoadmapStepId } from "./onboarding-roadmap"

describe("onboarding roadmap", () => {
  it("is ten ordered steps", () => {
    const { steps, total } = buildOnboardingRoadmap({ analyticsReady: false })

    expect(total).toBe(10)
    expect(steps.map((step) => step.number)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10])
    expect(steps[0].title).toBe("Onboard your AI agent")
    expect(steps[1].title).toBe("Onboard Atai Analytics")
  })

  it("starts with the agent step complete and analytics current", () => {
    const roadmap = buildOnboardingRoadmap({ analyticsReady: false })

    expect(roadmap.steps[0].state).toBe("completed")
    expect(roadmap.steps[1].state).toBe("current")
    expect(roadmap.steps[1].action).toBe("analytics")
    expect(roadmap.completed).toBe(1)
    expect(roadmap.currentId).toBe("analytics")
  })

  it("completes analytics only once it is actually ready", () => {
    const roadmap = buildOnboardingRoadmap({ analyticsReady: true })

    expect(roadmap.steps[1].state).toBe("completed")
    expect(roadmap.completed).toBe(2)
    expect(roadmap.currentId).toBeNull()
  })

  it("leaves steps 3–10 as placeholders that never mark themselves done", () => {
    const { steps } = buildOnboardingRoadmap({ analyticsReady: true })

    for (const step of steps.slice(2)) {
      expect(step.state).toBe("upcoming")
      expect(step.placeholder).toBe(true)
      expect(step.action).toBeUndefined()
    }
  })

  it("honours a step the founder marked complete by hand", () => {
    const roadmap = buildOnboardingRoadmap({ analyticsReady: false, completedStepIds: ["analytics"] })

    expect(roadmap.steps[1].state).toBe("completed")
    expect(roadmap.completed).toBe(2)
    expect(roadmap.currentId).toBeNull()
  })

  it("only accepts known step ids", () => {
    expect(isRoadmapStepId("analytics")).toBe(true)
    expect(isRoadmapStepId("made-up-step")).toBe(false)
  })
})
