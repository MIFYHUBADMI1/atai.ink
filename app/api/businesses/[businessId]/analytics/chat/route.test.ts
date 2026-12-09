import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("@/lib/billing/entitlements/require", () => ({
  authorizeBI: vi.fn(async () => null),
  entitlementDenial: (check: unknown) => check ?? null,
}))


const mocks = vi.hoisted(() => ({
  requireUser: vi.fn(),
  requireWorkspace: vi.fn(),
  rateLimit: vi.fn(),
  actorOf: vi.fn(),
  anchor: vi.fn(),
  hostname: vi.fn(),
  getBusiness: vi.fn(),
  analytics: vi.fn(),
  charge: vi.fn(),
  refund: vi.fn(),
  openRouterChatModel: vi.fn(),
  streamText: vi.fn(),
  getAvailableCredits: vi.fn(),
  createConversation: vi.fn(),
  getConversation: vi.fn(),
  appendMessages: vi.fn(),
  keepAlive: vi.fn(),
}))

vi.mock("@/lib/api/ai-protection", () => ({ withAiProtection: (_kind: string, fn: unknown) => fn }))
vi.mock("@/lib/auth/session", () => ({ requireUser: mocks.requireUser }))
vi.mock("@/lib/auth/rate-limit", () => ({ checkRateLimit: mocks.rateLimit }))
vi.mock("@/lib/business/http", () => ({ requireWorkspace: mocks.requireWorkspace, actorOf: mocks.actorOf }))
vi.mock("@/lib/business/service", () => ({ getBusiness: mocks.getBusiness }))
vi.mock("@/lib/connected-business/anchor", () => ({
  resolveBusinessAnchorProject: mocks.anchor,
  verifiedHostnameForBusiness: mocks.hostname,
}))
vi.mock("@/lib/analytics/product/service", () => ({ getProductAnalytics: mocks.analytics }))
vi.mock("@/lib/billing/credit-service", () => ({ getAvailableCredits: mocks.getAvailableCredits }))
vi.mock("@/lib/connected-business/assistant-conversations", () => ({
  createAssistantConversation: mocks.createConversation,
  getAssistantConversation: mocks.getConversation,
  appendAssistantMessages: mocks.appendMessages,
}))
vi.mock("@/lib/server/keep-alive", () => ({ keepAlive: mocks.keepAlive }))
vi.mock("@/lib/analysis/model", () => ({
  openRouterChatModel: mocks.openRouterChatModel,
  DEFAULT_FALLBACK_MODEL_ID: "fallback/free:free",
}))
vi.mock("ai", () => ({ streamText: mocks.streamText }))
vi.mock("@/lib/connected-business/analytics-team", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/connected-business/analytics-team")>()
  return { ...actual, chargeAnalyticsTeamMessage: mocks.charge, refundAnalyticsTeamMessage: mocks.refund }
})

import { emptyProductSummary } from "@/lib/analytics/product/summary"
import { POST } from "./route"

const summary = {
  ...emptyProductSummary(30),
  sessions: 6,
  pageViews: 24,
  pagesPerSession: 4,
  engagement: {
    ...emptyProductSummary(30).engagement,
    topRageTargets: [{ label: "Try again", path: "/troubleshooting/layout-breaks-on-mobile", count: 7 }],
  },
}

function request(body: Record<string, unknown>) {
  return new Request("https://atai.ink/api/businesses/biz_1/analytics/chat", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  })
}

function context() {
  return { params: Promise.resolve({ businessId: "biz_1" }) }
}

const call = (body: Record<string, unknown> = {}) =>
  POST(request({ messageId: "msg_12345678", message: "Why the rage clicks?", windowDays: 30, ...body }) as never, context())

describe("POST /api/businesses/[businessId]/analytics/chat", () => {
  afterEach(() => {
    delete process.env.OPENROUTER_FREE_MODEL
  })

  beforeEach(() => {
    vi.clearAllMocks()
    mocks.requireUser.mockResolvedValue({ id: "member_1", emailVerified: true })
    mocks.requireWorkspace.mockResolvedValue(undefined)
    mocks.rateLimit.mockResolvedValue(undefined)
    mocks.actorOf.mockReturnValue({ userId: "member_1" })
    mocks.anchor.mockResolvedValue({ project: { id: "anchor_1" }, ownerId: "owner_1" })
    mocks.hostname.mockResolvedValue("study.atai.ink")
    mocks.getBusiness.mockResolvedValue({ id: "biz_1", name: "Study" })
    mocks.analytics.mockResolvedValue(summary)
    mocks.charge.mockResolvedValue({ ok: true, key: "analytics_chat_biz_1_msg_12345678", available: 500 })
    mocks.getAvailableCredits.mockResolvedValue(500)
    mocks.createConversation.mockResolvedValue({ id: "ac_1" })
    mocks.getConversation.mockResolvedValue({ id: "ac_1" })
    mocks.appendMessages.mockResolvedValue(null)
    delete process.env.OPENROUTER_FREE_MODEL
    mocks.openRouterChatModel.mockImplementation((id: string) => ({ id }))
    mocks.streamText.mockReturnValue({
      textStream: (async function* () {
        yield "Rage clicks "
        yield "on `Try again`."
      })(),
    })
  })

  it("hands the browser its conversation id and saves the prose that was read", async () => {
    const response = await call({ messageId: "msg_saved_1", message: "Why the rage clicks?" })

    expect(response.headers.get("x-assistant-conversation-id")).toBe("ac_1")
    await response.text()
    await new Promise((resolve) => setTimeout(resolve, 0))

    expect(mocks.appendMessages).toHaveBeenCalledTimes(1)
    const saved = mocks.appendMessages.mock.calls[0][0]
    expect(saved).toMatchObject({
      id: "ac_1",
      userId: "member_1",
      businessId: "biz_1",
      kind: "analytics_team",
    })
    expect(saved.messages[0]).toMatchObject({ role: "user", content: "Why the rage clicks?" })
    expect(saved.messages[1]).toMatchObject({ role: "assistant", content: "Rage clicks on `Try again`." })
  })

  it("reuses the conversation the browser already has", async () => {
    const response = await call({ conversationId: "ac_existing" })
    expect(response.headers.get("x-assistant-conversation-id")).toBe("ac_1")
    expect(mocks.getConversation).toHaveBeenCalledWith({
      id: "ac_existing",
      userId: "member_1",
      businessId: "biz_1",
      kind: "analytics_team",
    })
    expect(mocks.createConversation).not.toHaveBeenCalled()
  })

  it("refuses below 20 credits before reading events or calling the model", async () => {
    mocks.getAvailableCredits.mockResolvedValue(12)

    const response = await call()

    expect(response.status).toBe(402)
    const body = await response.json()
    expect(body.error.code).toBe("INSUFFICIENT_CREDITS")
    expect(body.error.meta).toMatchObject({ required: 20, available: 12 })
    expect(mocks.analytics).not.toHaveBeenCalled()
    expect(mocks.charge).not.toHaveBeenCalled()
    expect(mocks.streamText).not.toHaveBeenCalled()
  })

  it("returns 402 when the ledger refuses the consume", async () => {
    mocks.charge.mockResolvedValue({ ok: false, key: null, available: 12 })

    const response = await call()

    expect(response.status).toBe(402)
    const body = await response.json()
    expect(body.error.code).toBe("INSUFFICIENT_CREDITS")
    expect(body.error.meta).toMatchObject({ required: 20, available: 12 })
    expect(mocks.streamText).not.toHaveBeenCalled()
  })

  it("only ever uses the server-chosen free model, ignoring a client-supplied one", async () => {
    const response = await call({ model: "anthropic/claude-opus", modelId: "gpt-4o" })

    expect(response.status).toBe(200)
    expect(await response.text()).toBe("Rage clicks on `Try again`.")
    expect(mocks.openRouterChatModel).toHaveBeenCalledWith("fallback/free:free")
    expect(mocks.openRouterChatModel.mock.calls.flat()).not.toContain("anthropic/claude-opus")
    expect(mocks.openRouterChatModel.mock.calls.flat()).not.toContain("gpt-4o")
    expect(mocks.charge).toHaveBeenCalledWith(
      expect.objectContaining({ userId: "member_1", businessId: "biz_1", messageId: "msg_12345678" }),
    )
    expect(mocks.refund).not.toHaveBeenCalled()
  })

  it("grounds the prompt in the brief with no identifiers", async () => {
    const response = await call()
    await response.text()

    const args = mocks.streamText.mock.calls[0][0] as { system: string; messages: Array<{ content: string }> }
    expect(args.system).toContain("Snapshot (aggregate, PII-free)")
    expect(args.system).toContain("Try again")
    expect(args.system).toContain("Early data preview")
    expect(args.system).not.toMatch(/visitorId|userId|sessionId/)
    expect(args.messages.at(-1)?.content).toBe("Why the rage clicks?")
  })

  it("uses the business's customised Analytics Team name and preferences", async () => {
    mocks.getBusiness.mockResolvedValue({
      id: "biz_1",
      name: "Study",
      teamSettings: {
        analyticsTeam: {
          name: "Growth Data Desk",
          role: "Retention analyst",
          tone: "coaching",
          instructions: "Focus on activation.",
        },
      },
    })

    const response = await call()
    await response.text()

    const args = mocks.streamText.mock.calls[0][0] as { system: string }
    expect(args.system).toContain("You are Growth Data Desk for Study")
    expect(args.system).toContain("Your role: Retention analyst.")
    expect(args.system).toContain("Focus on activation.")
  })

  it("retries the free fallback model when the primary yields no token", async () => {
    process.env.OPENROUTER_FREE_MODEL = "primary/free:free"
    mocks.streamText.mockImplementation((args: { model: { id: string } }) =>
      args.model.id === "primary/free:free"
        ? {
            textStream: (async function* () {
              throw new Error("model not found")
            })(),
          }
        : {
            textStream: (async function* () {
              yield "Fallback answer."
            })(),
          },
    )

    const response = await call()

    expect(response.status).toBe(200)
    expect(await response.text()).toBe("Fallback answer.")
    expect(mocks.openRouterChatModel.mock.calls.flat()).toEqual([
      "primary/free:free",
      "fallback/free:free",
    ])
    expect(mocks.refund).not.toHaveBeenCalled()
  })

  it("refunds and answers 502 when no model produces a token", async () => {
    process.env.OPENROUTER_FREE_MODEL = "primary/free:free"
    mocks.streamText.mockReturnValue({
      textStream: (async function* () {
        throw new Error("provider down")
      })(),
    })

    const response = await call()
    expect(response.status).toBe(502)
    const body = await response.json()
    expect(body.error.code).toBe("UPSTREAM_UNAVAILABLE")

    expect(mocks.refund).toHaveBeenCalledWith({
      userId: "member_1",
      businessId: "biz_1",
      chargeKey: "analytics_chat_biz_1_msg_12345678",
    })
  })

  it("rejects a message without an id", async () => {
    const response = await POST(request({ message: "hi" }) as never, context())
    expect(response.status).toBe(422)
    expect(mocks.charge).not.toHaveBeenCalled()
  })
})
