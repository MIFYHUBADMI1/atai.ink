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
})
