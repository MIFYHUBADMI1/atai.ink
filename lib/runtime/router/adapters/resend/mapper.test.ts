import { beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("server-only", () => ({}))

import { toResendRequest } from "./mapper"
import { ProviderExecutionError } from "@/lib/runtime/router/adapter"

beforeEach(() => {
  process.env.RESEND_FROM_EMAIL = "Atai <hello@atai.ink>"
})

describe("email recipient validation", () => {
  it("rejects a reserved example recipient as caller input, not a provider outage", () => {
    expect(() =>
      toResendRequest({ to: ["qa@example.com"], subject: "Probe", text: "Hello" }),
    ).toThrowError(ProviderExecutionError)

    try {
      toResendRequest({ to: ["qa@example.com"], subject: "Probe", text: "Hello" })
    } catch (error) {
      const providerError = error as ProviderExecutionError
      expect(providerError.category).toBe("unsupported_operation")
      expect(providerError.message).toContain("qa@example.com")
      expect(providerError.message).toContain("reserved test address")
    }
  })

  it("accepts a normal recipient", () => {
    const translated = toResendRequest({ to: ["founder@atai.ink"], subject: "Probe", text: "Hello" })
    expect(translated.body.to).toEqual(["founder@atai.ink"])
  })
})
