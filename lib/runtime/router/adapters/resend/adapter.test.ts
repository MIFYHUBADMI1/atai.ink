import "server-only"
import { beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("server-only", () => ({}))
vi.mock("./client", () => ({ executeSendEmail: vi.fn() }))

import { executeSendEmail } from "./client"
import { resendAdapter } from "./adapter"
import type { ProviderExecutionRequest } from "@/runtime/contracts/router"

const mockedSend = vi.mocked(executeSendEmail)

function request(idempotencyKey?: string): ProviderExecutionRequest {
  return {
    auth: {
      apiKeyId: "key_1",
      userId: "user_1",
      projectId: "proj_1",
      environment: "development",
      scopes: [],
    },
    requestId: "rtreq_test",
    ...(idempotencyKey ? { idempotencyKey } : {}),
    request: {
      capability: "email",
      operation: "send",
      input: { to: ["founder@atai.ink"], subject: "Probe", text: "Hello" },
    },
  } as ProviderExecutionRequest
}

beforeEach(() => {
  process.env.RESEND_FROM_EMAIL = "Atai <hello@atai.ink>"
  mockedSend.mockReset()
  mockedSend.mockResolvedValue({ id: "email_1" })
})

describe("email idempotency", () => {
  it("forwards the caller's Idempotency-Key to the provider", async () => {
    await resendAdapter.execute(request("caller-key"))
    expect(mockedSend).toHaveBeenCalledWith(expect.objectContaining({ idempotencyKey: "caller-key" }))
  })

  it("falls back to the request id when the caller sent no key", async () => {
    await resendAdapter.execute(request())
    expect(mockedSend).toHaveBeenCalledWith(expect.objectContaining({ idempotencyKey: "rtreq_test" }))
  })
})
