import { beforeEach, describe, expect, it, vi } from "vitest"

const state = vi.hoisted(() => ({
  updateOne: vi.fn(),
  findOneAndUpdate: vi.fn(),
  findOne: vi.fn(),
  runAgentTurn: vi.fn(),
  refundCofounderMessage: vi.fn(),
  loggerSafe: vi.fn(),
}))

vi.mock("@/lib/db/collections", () => ({
  seoSuggestionsCol: async () => ({
    findOneAndUpdate: state.findOneAndUpdate,
    updateOne: state.updateOne,
    findOne: state.findOne,
  }),
  usersCol: async () => ({
    findOne: async () => ({ id: "user-1", name: "Ada", email: "ada@example.com", emailVerified: true }),
  }),
}))

vi.mock("@/lib/cofounder/agent", () => ({
  runAgentTurn: state.runAgentTurn,
  loggerSafe: state.loggerSafe,
}))

vi.mock("@/lib/cofounder/credits", () => ({ refundCofounderMessage: state.refundCofounderMessage }))

vi.mock("@/lib/connected-business/cofounder", () => ({
  resolveBusinessConversation: async () => ({ id: "conv-1", messages: [] }),
}))

import { generateSeoSuggestion, seoSuggestionChargeKey } from "./seo-suggestions"
import { seoSpecialistModelTier } from "./seo-specialist"
import type { SeoSuggestionDoc } from "@/lib/types/seo-suggestion"

function doc(attemptId: string): SeoSuggestionDoc {
  return {
    id: "seos_1",
    businessId: "biz-1",
    projectId: "project-1",
    userId: "user-1",
    scope: "site",
    request: "Investigate the site",
    requestKey: "key-1",
    title: "Overall website improvement plan",
    status: "generating",
    implementationStatus: "proposed",
    attempts: 1,
    attemptId,
    evidence: { capturedAt: 1, hostname: "example.com", verified: true, sources: [], opportunities: [] },
    createdAt: 1,
    updatedAt: 1,
  }
}

describe("generateSeoSuggestion attempt guard", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    state.runAgentTurn.mockResolvedValue({ reply: "# File\n\nContent", messages: [], preparedActions: [] })
    state.refundCofounderMessage.mockResolvedValue(undefined)
    state.updateOne.mockResolvedValue({ modifiedCount: 1, matchedCount: 1 })
  })

  it("writes nothing when another worker already claimed the file", async () => {
    state.findOneAndUpdate.mockResolvedValue(null)

    await generateSeoSuggestion("seos_1")

    expect(state.runAgentTurn).not.toHaveBeenCalled()
    expect(state.updateOne).not.toHaveBeenCalled()
    expect(state.refundCofounderMessage).not.toHaveBeenCalled()
  })

  it("ignores a document whose token belongs to another attempt", async () => {
    state.findOneAndUpdate.mockResolvedValue({ ...doc("someone-else"), attemptId: "someone-else" })

    await generateSeoSuggestion("seos_1")

    expect(state.runAgentTurn).not.toHaveBeenCalled()
  })

  it("claims atomically and charges with the attempt's own ledger key", async () => {
    let claimedToken = ""
    state.findOneAndUpdate.mockImplementation(async (_filter, update) => {
      claimedToken = update.$set.attemptId
      return doc(claimedToken)
    })

    await generateSeoSuggestion("seos_1")

    expect(state.findOneAndUpdate).toHaveBeenCalledTimes(1)
    const [filter] = state.findOneAndUpdate.mock.calls[0]
    expect(filter).toMatchObject({ id: "seos_1", status: { $in: ["queued", "failed"] } })
    expect(claimedToken).not.toBe("")

    const [turnInput] = state.runAgentTurn.mock.calls[0]
    expect(turnInput.chargeKey).toBe(seoSuggestionChargeKey("seos_1", claimedToken))
    expect(turnInput.modelTier.creditsPerMessage).toBe(20)
    expect(state.refundCofounderMessage).not.toHaveBeenCalled()
  })

  it("filters the completion write by the attempt token", async () => {
    let claimedToken = ""
    state.findOneAndUpdate.mockImplementation(async (_filter, update) => {
      claimedToken = update.$set.attemptId
      return doc(claimedToken)
    })

    await generateSeoSuggestion("seos_1")

    const completion = state.updateOne.mock.calls.at(-1)
    expect(completion?.[0]).toEqual({ id: "seos_1", attemptId: claimedToken, status: "generating" })
    expect(completion?.[1].$set.status).toBe("completed")
  })

  it("refunds and keeps the newer attempt's state when a superseded run finishes", async () => {
    let claimedToken = ""
    state.findOneAndUpdate.mockImplementation(async (_filter, update) => {
      claimedToken = update.$set.attemptId
      return doc(claimedToken)
    })
    // A newer attempt claimed the file while this run was thinking: the
    // attempt-filtered write matches nothing.
    state.updateOne.mockResolvedValue({ modifiedCount: 0, matchedCount: 0 })

    await generateSeoSuggestion("seos_1")

    expect(state.refundCofounderMessage).toHaveBeenCalledTimes(1)
    expect(state.refundCofounderMessage).toHaveBeenCalledWith(
      "user-1",
      "conv-1",
      seoSpecialistModelTier(),
      seoSuggestionChargeKey("seos_1", claimedToken),
    )
    expect(state.loggerSafe).toHaveBeenCalledWith(
      "warn",
      "SEO suggestion superseded before write",
      expect.objectContaining({ suggestionId: "seos_1", attemptId: claimedToken }),
    )
  })

  it("marks a failure only for the attempt that owns the file", async () => {
    let claimedToken = ""
    state.findOneAndUpdate.mockImplementation(async (_filter, update) => {
      claimedToken = update.$set.attemptId
      return doc(claimedToken)
    })
    state.runAgentTurn.mockRejectedValue(new Error("model exploded"))

    await generateSeoSuggestion("seos_1")

    const failure = state.updateOne.mock.calls.at(-1)
    expect(failure?.[0]).toEqual({ id: "seos_1", attemptId: claimedToken })
    expect(failure?.[1].$set.status).toBe("failed")
    // runAgentTurn already refunded its own failed turn; the job must not
    // refund a second time.
    expect(state.refundCofounderMessage).not.toHaveBeenCalled()
  })

  it("refunds a turn that returned an unusable reply", async () => {
    let claimedToken = ""
    state.findOneAndUpdate.mockImplementation(async (_filter, update) => {
      claimedToken = update.$set.attemptId
      return doc(claimedToken)
    })
    state.runAgentTurn.mockResolvedValue({
      reply: "I hit a problem reaching my tools. Please try again in a moment.",
      messages: [],
      preparedActions: [],
    })

    await generateSeoSuggestion("seos_1")

    expect(state.refundCofounderMessage).toHaveBeenCalledTimes(1)
    const failure = state.updateOne.mock.calls.at(-1)
    expect(failure?.[1].$set.status).toBe("failed")
  })
})
