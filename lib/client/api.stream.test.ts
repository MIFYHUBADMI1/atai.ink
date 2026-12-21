import { afterEach, describe, expect, it, vi } from "vitest"

import { postNdjson } from "./api"

function ndjsonResponse(lines: string[], status = 200): Response {
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      const encoder = new TextEncoder()
      for (const line of lines) controller.enqueue(encoder.encode(`${line}\n`))
      controller.close()
    },
  })
  return new Response(body, { status, headers: { "content-type": "application/x-ndjson" } })
}

describe("postNdjson failure routing", () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it("rejects an AI timeout without opening the plan-limit dialog", async () => {
    const dispatchEvent = vi.fn()
    vi.stubGlobal("window", { dispatchEvent })
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        ndjsonResponse([
          JSON.stringify({
            error: {
              code: "AI_UNAVAILABLE",
              message: "The co-founder took too long to reply. Try a shorter message, or send it again.",
            },
          }),
        ]),
      ),
    )

    await expect(postNdjson("/api/chat", {}, { onDelta: () => {} })).rejects.toMatchObject({
      code: "AI_UNAVAILABLE",
    })
    expect(dispatchEvent).not.toHaveBeenCalled()
  })

  it("still announces a plan limit refused before the stream started", async () => {
    const dispatchEvent = vi.fn()
    vi.stubGlobal("window", { dispatchEvent })
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        new Response(
          JSON.stringify({ ok: false, error: { code: "PLAN_LIMIT", message: "Your plan does not include this." } }),
          { status: 402, headers: { "content-type": "application/json" } },
        ),
      ),
    )

    await expect(postNdjson("/api/chat", {}, { onDelta: () => {} })).rejects.toMatchObject({
      code: "PLAN_LIMIT",
    })
    expect(dispatchEvent).toHaveBeenCalledTimes(1)
    expect((dispatchEvent.mock.calls[0][0] as CustomEvent).type).toBe("atai:plan-limit")
  })
})
