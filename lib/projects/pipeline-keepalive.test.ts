import { readFileSync } from "node:fs"
import { beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({ after: vi.fn() }))
vi.mock("next/server", () => ({ after: mocks.after }))

import { keepPipelineAlive } from "./pipeline-keepalive"

beforeEach(() => {
  mocks.after.mockReset()
})

describe("keepPipelineAlive", () => {
  it("registers the running pipeline with after", async () => {
    const work = Promise.resolve("done")
    keepPipelineAlive(work)

    expect(mocks.after).toHaveBeenCalledTimes(1)
    expect(await mocks.after.mock.calls[0]![0]!()).toBe("done")
  })

  it("does not throw outside a request scope", () => {
    mocks.after.mockImplementation(() => {
      throw new Error("after() was called outside a request scope")
    })

    expect(() => keepPipelineAlive(Promise.resolve())).not.toThrow()
  })

  it("never detaches project creation or recovery pipelines", () => {
    const createSource = readFileSync("lib/projects/create-project.ts", "utf8")
    const recoverySource = readFileSync("lib/projects/pipeline-recovery.ts", "utf8")

    expect(createSource).not.toMatch(/void\s+startProjectPipeline/)
    expect(createSource).toContain("await startAnalysis(project)")
    expect(recoverySource).not.toMatch(/void\s+runWithAutoRetry/)
    expect(recoverySource).toContain("keepPipelineAlive(runWithAutoRetry")
  })
})
