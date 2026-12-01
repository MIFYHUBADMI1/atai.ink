import { beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("server-only", () => ({}))

const { configured, search } = vi.hoisted(() => ({
  configured: vi.fn(() => true),
  search: vi.fn(),
}))

vi.mock("@/lib/integrations/firecrawl/client", () => ({
  isFirecrawlConfigured: configured,
  searchMultiSource: search,
}))

import { checkSearchVisibility } from "./search-visibility"

function response(web: Array<{ title: string; url: string; description?: string }>) {
  return { success: true, data: { web }, creditsUsed: 1 }
}

describe("SEO search visibility sample", () => {
  beforeEach(() => {
    configured.mockReturnValue(true)
    search.mockReset()
  })

  it("keeps only pages on the audited site and labels the sample honestly", async () => {
    search.mockResolvedValue(
      response([
        { title: "Pricing", url: "https://shop.example.com/pricing", description: "Plans" },
        { title: "A competitor", url: "https://competitor.example/pricing" },
        { title: "Docs", url: "https://docs.shop.example.com/start" },
      ]),
    )

    const result = await checkSearchVisibility("https://www.shop.example.com")

    expect(result.status).toBe("observed")
    expect(result.query).toBe("site:shop.example.com")
    expect(result.results.map((row) => row.url)).toEqual([
      "https://shop.example.com/pricing",
      "https://docs.shop.example.com/start",
    ])
    expect(result.note).toContain("not Google Search Console")
    expect(result.note).toContain("does not measure ranking position")
  })

  it("treats an empty sample as a visibility gap after a domain-restricted retry", async () => {
    search.mockResolvedValue(response([]))

    const result = await checkSearchVisibility("https://shop.example.com")

    expect(result.status).toBe("observed")
    expect(result.results).toEqual([])
    expect(result.note).toContain("serious visibility gap")
    expect(search).toHaveBeenCalledTimes(2)
    expect(search.mock.calls[1][1]).toMatchObject({ includeDomains: ["shop.example.com"] })
  })

  it("falls back to includeDomains when the site: query returns nothing", async () => {
    search
      .mockResolvedValueOnce(response([]))
      .mockResolvedValueOnce(response([{ title: "Pricing", url: "https://shop.example.com/pricing" }]))

    const result = await checkSearchVisibility("https://shop.example.com")

    expect(result.results).toHaveLength(1)
    expect(result.note).toContain("domain-restricted search found 1 page")
  })

  it("returns an unavailable sample when the provider is not configured", async () => {
    configured.mockReturnValue(false)

    const result = await checkSearchVisibility("https://shop.example.com")

    expect(result.status).toBe("unavailable")
    expect(result.results).toEqual([])
    expect(search).not.toHaveBeenCalled()
  })

  it("returns an unavailable sample when the provider fails", async () => {
    search.mockRejectedValue(new Error("provider down"))

    const result = await checkSearchVisibility("https://shop.example.com")

    expect(result.status).toBe("unavailable")
    expect(result.note).toContain("crawl findings are still valid")
  })
})
