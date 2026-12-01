import { beforeEach, describe, expect, it, vi } from "vitest"

const redirect = vi.hoisted(() => vi.fn())

vi.mock("next/navigation", () => ({ redirect }))

import BusinessReadsPage from "./page"

beforeEach(() => {
  vi.clearAllMocks()
  redirect.mockImplementation((url: string) => {
    throw new Error(`redirect:${url}`)
  })
})

describe("legacy co-founder reads route", () => {
  it("redirects to the combined read and SEO audit", async () => {
    await expect(
      BusinessReadsPage({ params: Promise.resolve({ businessId: "biz_1" }) }),
    ).rejects.toThrow("redirect:/business/biz_1/seo-conversion-audit")
  })
})
