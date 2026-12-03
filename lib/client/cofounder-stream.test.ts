import { describe, expect, it, vi } from "vitest"

vi.mock("@/lib/client/api", () => ({ postNdjson: vi.fn() }))

import { postNdjson } from "@/lib/client/api"
import { sendCofounderStream } from "./cofounder-stream"

const done = {
  conversationId: "cc_1",
  reply: "",
  messages: [],
  preparedActions: [],
  maxToolSteps: 1,
  scope: { kind: "business" as const, id: "b1" },
}

describe("sendCofounderStream", () => {
  it("sends the current screen so the reply matches the page", async () => {
    vi.mocked(postNdjson).mockResolvedValue(done)

    await sendCofounderStream({
      message: "What should I fix first?",
      scope: { kind: "business", id: "b1" },
      currentRoute: "/business/b1/plan",
      onDelta: () => {},
    })

    expect(postNdjson).toHaveBeenCalledWith(
      "/api/cofounder/stream",
      expect.objectContaining({
        message: "What should I fix first?",
        scope: { kind: "business", id: "b1" },
        currentRoute: "/business/b1/plan",
      }),
      expect.any(Object),
    )
  })

  it("omits the route when the caller has none", async () => {
    vi.mocked(postNdjson).mockResolvedValue(done)

    await sendCofounderStream({
      message: "Hello",
      scope: { kind: "none" },
      onDelta: () => {},
    })

    const body = vi.mocked(postNdjson).mock.calls[0]?.[1] as Record<string, unknown>
    expect(body).not.toHaveProperty("currentRoute")
  })
})
