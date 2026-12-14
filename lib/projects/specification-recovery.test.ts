import { beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("server-only", () => ({}))
vi.mock("@/lib/logging/logger", () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}))
vi.mock("@/lib/store/store", () => ({
  store: { updateProject: vi.fn(async () => undefined) },
}))

import { store } from "@/lib/store/store"
import type { Project } from "@/lib/types/project"
import { recoverProjectSpecification } from "./specification-recovery"

function project(overrides: Partial<Project> = {}): Project {
  return {
    id: "project-1",
    name: "SkillHire",
    state: "plan_failed",
    aiArtifacts: [
      {
        id: "spec-1",
        kind: "specification",
        label: "Application specification",
        status: "ready",
        content: { title: "SkillHire", description: "Book vetted local operators." },
        at: 1,
      },
    ],
    ...overrides,
  } as unknown as Project
}

describe("recoverProjectSpecification", () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it("restores a captured plan and marks the project plan-ready", async () => {
    const recovered = await recoverProjectSpecification(project())

    expect(recovered?.specification?.title).toBe("SkillHire")
    expect(recovered?.state).toBe("plan_ready")
    expect(store.updateProject).toHaveBeenCalledWith(
      "project-1",
      expect.objectContaining({
        state: "plan_ready",
        specification: expect.objectContaining({ title: "SkillHire" }),
      }),
    )
  })

  it("still returns the captured plan when the repair write fails", async () => {
    vi.mocked(store.updateProject).mockRejectedValueOnce(new Error("db down"))

    const recovered = await recoverProjectSpecification(project())

    expect(recovered?.specification?.title).toBe("SkillHire")
    expect(recovered?.state).toBe("plan_ready")
  })

  it("leaves a project that already has a plan untouched", async () => {
    const existing = project({
      specification: { title: "Existing" } as Project["specification"],
    })

    const recovered = await recoverProjectSpecification(existing)

    expect(recovered).toBe(existing)
    expect(store.updateProject).not.toHaveBeenCalled()
  })

  it("leaves a project with no captured plan untouched", async () => {
    const empty = project({ aiArtifacts: [] })

    const recovered = await recoverProjectSpecification(empty)

    expect(recovered).toBe(empty)
    expect(store.updateProject).not.toHaveBeenCalled()
  })
})
