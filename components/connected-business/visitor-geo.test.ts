import { describe, expect, it } from "vitest"

import { buildVisitorCountryRows, flagEmoji, formatVisitorCount, formatVisitorShare, normalizeCountryId } from "./visitor-geo"

const countries = [
  { name: "us", sessions: 12, visitors: 10 },
  { name: "GB", sessions: 8, visitors: 6 },
  { name: "de", sessions: 5, visitors: 4 },
  { name: "AF", sessions: 1, visitors: 1 },
]

describe("buildVisitorCountryRows", () => {
  it("maps ISO codes to names and numeric atlas ids", () => {
    const rows = buildVisitorCountryRows(countries, 20)

    expect(rows.map((row) => row.name)).toEqual(["United States", "United Kingdom", "Germany", "Afghanistan"])
    expect(rows.map((row) => row.numericId)).toEqual(["840", "826", "276", "4"])
  })

  it("sorts by visitors and shares against the window total", () => {
    const rows = buildVisitorCountryRows(countries, 20)

    expect(rows.map((row) => row.visitors)).toEqual([10, 6, 4, 1])
    expect(rows.map((row) => row.share)).toEqual([50, 30, 20, 5])
  })

  it("keeps an unknown country in the list without a map id", () => {
    const rows = buildVisitorCountryRows([{ name: "ZZ", sessions: 2, visitors: 2 }], 10)

    expect(rows[0]).toMatchObject({ code: "ZZ", name: "ZZ", numericId: undefined, share: 20 })
  })

  it("resolves full country names and long unknown values instead of throwing", () => {
    const rows = buildVisitorCountryRows(
      [
        { name: "United States", sessions: 6, visitors: 5 },
        { name: "united kingdom", sessions: 3, visitors: 3 },
        { name: "Atlantis", sessions: 1, visitors: 1 },
      ],
      10,
    )

    expect(rows.map((row) => row.code)).toEqual(["US", "GB", "ATLANTIS"])
    expect(rows.map((row) => row.name)).toEqual(["United States", "United Kingdom", "Atlantis"])
  })

  it("falls back to located visitors when the window total is missing", () => {
    const rows = buildVisitorCountryRows(countries, 0)

    expect(rows.reduce((sum, row) => sum + row.share, 0)).toBeCloseTo(100)
  })
})

describe("normalizeCountryId", () => {
  it("drops leading zeroes and ignores invalid ids", () => {
    expect(normalizeCountryId("004")).toBe("4")
    expect(normalizeCountryId(840)).toBe("840")
    expect(normalizeCountryId("-99")).toBeUndefined()
    expect(normalizeCountryId(undefined)).toBeUndefined()
  })
})

describe("flagEmoji", () => {
  it("builds the regional-indicator flag from an ISO code", () => {
    expect(flagEmoji("US")).toBe(String.fromCodePoint(0x1f1fa, 0x1f1f8))
    expect(flagEmoji("gb")).toBe(String.fromCodePoint(0x1f1ec, 0x1f1e7))
  })

  it("returns nothing rather than a broken glyph", () => {
    expect(flagEmoji("USA")).toBe("")
    expect(flagEmoji("")).toBe("")
    expect(flagEmoji("7")).toBe("")
  })
})

describe("formatVisitorShare", () => {
  it("keeps a useful precision at every scale", () => {
    expect(formatVisitorShare(0)).toBe("0.0")
    expect(formatVisitorShare(0.05)).toBe("<0.1")
    expect(formatVisitorShare(4.24)).toBe("4.2")
    expect(formatVisitorShare(12.6)).toBe("13")
  })
})

describe("formatVisitorCount", () => {
  it("groups thousands the same way on the server and in the browser", () => {
    expect(formatVisitorCount(1234)).toBe("1,234")
    expect(formatVisitorCount(12.6)).toBe("13")
    expect(formatVisitorCount(1_222_000)).toBe("1.22M+")
  })
})
