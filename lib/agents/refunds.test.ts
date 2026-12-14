import { beforeEach, describe, expect, it, vi } from "vitest"

const { grantCredits } = vi.hoisted(() => ({ grantCredits: vi.fn() }))
vi.mock("@/lib/billing/credit-service", () => ({ grantCredits }))

const { refundAgentRunCharge } = await import("./refunds")

const run = {
  userId: "user_1",
  id: "agentrun_1",
  chargeKey: "agent_run_agentrun_1",
  charge: { subscriptionConsumed: 150, permanentConsumed: 100 },
  kind: "scout",
}

describe("refundAgentRunCharge", () => {
  beforeEach(() => grantCredits.mockReset())

  it("returns the exact amount consumed under one idempotency key", async () => {
    grantCredits.mockResolvedValue({})
    await expect(refundAgentRunCharge(run)).resolves.toBe(true)
    expect(grantCredits).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: "user_1",
        creditType: "permanent",
        amount: 250,
        transactionType: "other_reversal",
        idempotencyKey: "agent_run_agentrun_1_refund",
        referenceId: "agentrun_1",
      }),
    )
  })

  it("does nothing for a run that was never charged", async () => {
    await expect(refundAgentRunCharge({ ...run, chargeKey: undefined })).resolves.toBe(false)
    await expect(refundAgentRunCharge({ ...run, charge: { subscriptionConsumed: 0, permanentConsumed: 0 } })).resolves.toBe(false)
    expect(grantCredits).not.toHaveBeenCalled()
  })
})
