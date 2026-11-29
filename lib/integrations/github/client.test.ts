import { afterEach, describe, expect, it, vi } from "vitest"

import { getRepo } from "./client"

afterEach(() => {
  vi.unstubAllGlobals()
})

describe("GitHub client", () => {
  it("bounds every API request with a timeout signal", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ name: "repo", default_branch: "main", private: false }),
    })
    vi.stubGlobal("fetch", fetchMock)

    await getRepo(null, "owner", "repo")

    const init = fetchMock.mock.calls[0]![1] as RequestInit
    expect(init.signal).toBeInstanceOf(AbortSignal)
  })
})
