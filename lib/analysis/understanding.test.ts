import { beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("server-only", () => ({}))
vi.mock("ai", () => ({ generateText: vi.fn() }))
vi.mock("@/lib/analysis/model", () => ({
  MODEL: "handle:shared",
  MODEL_ID: "shared/model",
  DEFAULT_FALLBACK_MODEL_ID: "fallback/model",
  resolveModelId: (id: string) => id,
  openRouterChatModel: (id: string) => `handle:${id}`,
}))
vi.mock("@/lib/planning/engine", () => ({
  classifyPlanningFailure: vi.fn(() => "provider_error"),
}))
vi.mock("@/lib/logging/logger", () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}))

import { generateText } from "ai"
import { analyzeWebsite } from "./understanding"
import type { WebsiteEvidence } from "@/lib/integrations/firecrawl/types"

const textMock = vi.mocked(generateText)

const ENGINE = {
  tierId: "spark",
  tierName: "Spark",
  modelId: "engine/model",
  creditsPerMessage: 0,
}

const evidence: WebsiteEvidence = {
  sourceUrl: "https://example.com",
  title: "Example",
  pages: [
    {
      url: "https://example.com",
      title: "Example",
      markdown: "A booking product for independent studios.",
      headings: ["Book a studio", "Pricing"],
      links: [],
      images: [],
    },
  ],
  navigation: ["Home", "Pricing"],
  assets: [],
  screenshots: [],
  metadata: {},
  usage: { pagesCrawled: 1, creditsEstimated: 1, cached: false },
  collectedAt: 1,
}

function payload(overrides: Record<string, unknown> = {}) {
  return {
    applicationType: "saas",
    purpose: "Let studios take bookings online.",
    pages: [{ url: "https://example.com", title: "Example", importance: "primary" }],
    userFlows: [{ name: "Book a studio", steps: ["Pick a date", "Pay"], confidence: "observed" }],
    dataEntities: [{ name: "Booking", fields: ["date", "studio"], confidence: "observed" }],
    suggestedFeatures: ["Online booking"],
    ...overrides,
  }
}

function reply(value: Record<string, unknown>) {
  return { text: JSON.stringify(value) }
}

beforeEach(() => {
  vi.clearAllMocks()
})

describe("analyzeWebsite", () => {
  it("runs on the founder's engine and carries their notes into the read", async () => {
    textMock.mockResolvedValueOnce(reply(payload()))

    const result = await analyzeWebsite(evidence, {
      engine: ENGINE,
      founderNotes: "Add a waitlist for the autumn cohort.",
    })

    expect(textMock).toHaveBeenCalledTimes(1)
    const call = textMock.mock.calls[0][0] as { model: string; prompt: string }
    expect(call.model).toBe("handle:engine/model")
    expect(call.prompt).toContain("Add a waitlist for the autumn cohort.")
    expect(result.founderContext).toBe("Add a waitlist for the autumn cohort.")
    expect(result.pages[0].url).toBe("https://example.com")
  })

  it("tries one different model when the selected engine fails", async () => {
    textMock
      .mockRejectedValueOnce(new Error("model not found"))
      .mockResolvedValueOnce(reply(payload()))

    const result = await analyzeWebsite(evidence, { engine: ENGINE })

    expect(textMock).toHaveBeenCalledTimes(2)
    expect((textMock.mock.calls[1][0] as { model: string }).model).toBe("handle:fallback/model")
    expect(result.pages).toHaveLength(1)
  })

  it("names the engine and stage when no model can produce the read", async () => {
    textMock.mockRejectedValue(new Error("model not found"))

    await expect(analyzeWebsite(evidence, { engine: ENGINE })).rejects.toMatchObject({
      stage: "understanding",
      engine: { tierId: "spark", modelId: "engine/model" },
      reason: "provider_error",
    })
  })

  it("treats a reply that describes nothing as a format failure", async () => {
    textMock.mockResolvedValue(reply({}))

    await expect(analyzeWebsite(evidence, { engine: ENGINE })).rejects.toMatchObject({
      stage: "understanding",
      engine: { tierId: "spark", modelId: "engine/model" },
    })
    // Three attempts on the selected engine, one on the different fallback.
    expect(textMock).toHaveBeenCalledTimes(4)
    expect((textMock.mock.calls[3][0] as { model: string }).model).toBe("handle:fallback/model")
  })

  it("keeps a usable reply when one item is malformed", async () => {
    textMock.mockResolvedValueOnce(
      reply(
        payload({
          pages: [
            { href: "https://example.com/about", title: "About" },
            { title: "No address" },
          ],
          components: [{ name: "Navigation", confidence: "high" }],
          dataEntities: [{ name: "Booking", fields: "date" }],
          userFlows: [{ name: "Book", steps: "Pick a date" }],
        }),
      ),
    )

    const result = await analyzeWebsite(evidence, { engine: ENGINE })

    expect(result.pages).toHaveLength(1)
    expect(result.pages[0].url).toBe("https://example.com/about")
    expect(result.components[0].confidence).toBe("inferred")
    expect(result.dataEntities[0].fields).toEqual(["date"])
    expect(result.userFlows[0].steps).toEqual(["Pick a date"])
  })
})
