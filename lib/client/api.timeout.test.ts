import { afterEach, describe, expect, it, vi } from "vitest"

import { postJson } from "./api"

describe("postJson request timeout", () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it("uses the caller's timeout instead of the 15s JSON default", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn((_url: string, init: RequestInit) => {
        return new Promise((_resolve, reject) => {
          const signal = init.signal
          if (signal?.aborted) {
            reject(new DOMException("The operation was aborted due to timeout", "TimeoutError"))
            return
          }
          signal?.addEventListener(
            "abort",
            () => reject(new DOMException("The operation was aborted due to timeout", "TimeoutError")),
            { once: true },
          )
        })
      }),
    )

    await expect(postJson("/api/slow", {}, { timeoutMs: 10 })).rejects.toMatchObject({
      name: "TimeoutError",
    })
  })
})
