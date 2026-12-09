import { describe, expect, it } from "vitest"

import { LESSON_STAGES } from "@/lib/lessons/types"
import {
  FOUNDER_PLAYBOOKS,
  isPlaybookStage,
  playbookForStage,
  playbookHref,
} from "./catalog"

describe("founder playbooks", () => {
  it("covers every business stage exactly once", () => {
    expect(FOUNDER_PLAYBOOKS.map((playbook) => playbook.stage)).toEqual([...LESSON_STAGES])
    expect(new Set(FOUNDER_PLAYBOOKS.map((playbook) => playbook.id)).size).toBe(FOUNDER_PLAYBOOKS.length)
  })

  it("gives each playbook a sequence, a checklist and a co-founder prompt", () => {
    for (const playbook of FOUNDER_PLAYBOOKS) {
      expect(playbook.title.length).toBeGreaterThan(10)
      expect(playbook.summary.length).toBeGreaterThan(20)
      expect(playbook.outcome.length).toBeGreaterThan(20)
      expect(playbook.whenToUse.length).toBeGreaterThan(20)
      expect(playbook.steps.length).toBeGreaterThanOrEqual(5)
      expect(playbook.checklist.length).toBeGreaterThanOrEqual(4)
      expect(playbook.cofounderPrompt.length).toBeGreaterThan(40)
      expect(new Set(playbook.steps.map((step) => step.id)).size).toBe(playbook.steps.length)
    }
  })

  it("only links to internal destinations or explicit external URLs", () => {
    for (const playbook of FOUNDER_PLAYBOOKS) {
      for (const step of playbook.steps) {
        if (!step.href) continue
        expect(step.href.startsWith("/") || step.href.startsWith("https://")).toBe(true)
      }
    }
  })

  it("defaults to planning and accepts only real stages", () => {
    expect(playbookForStage(undefined).stage).toBe("planning")
    expect(playbookForStage("nonsense" as never).stage).toBe("planning")
    expect(playbookForStage("growing").stage).toBe("growing")
    expect(isPlaybookStage("live")).toBe(true)
    expect(isPlaybookStage("paused")).toBe(false)
    expect(playbookHref("building")).toBe("/playbooks?stage=building")
  })
})
