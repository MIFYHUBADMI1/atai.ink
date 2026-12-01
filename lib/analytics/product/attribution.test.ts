import { describe, expect, it } from "vitest"

import {
  channelFor,
  isPiiLikeKey,
  normaliseClickPosition,
  normaliseFirstTouch,
  normaliseForm,
  normaliseGeo,
  normaliseOrigin,
  normaliseReferrerUrl,
  normaliseRevenue,
  normaliseScrollDepth,
  normaliseUtm,
  originAllowed,
  parseUtmFromUrl,
  referrerHostOf,
} from "./attribution"

describe("attribution", () => {
  it("keeps the referring URL but removes credentials and sensitive query keys", () => {
    const url = normaliseReferrerUrl("https://user:pass@example.com/landing?utm_source=newsletter&token=abc&email=a%40b.com#top")
    expect(url).toBe("https://example.com/landing?utm_source=newsletter")
    expect(referrerHostOf(url)).toBe("example.com")
  })

  it("reads UTM parameters from a landing URL and normalizes source/medium", () => {
    expect(parseUtmFromUrl("https://shop.example/?utm_source=Google&utm_medium=CPC&utm_campaign=Spring")).toEqual({
      source: "google",
      medium: "cpc",
      campaign: "Spring",
    })
    expect(normaliseUtm({ source: " Meta ", medium: "Social" })).toEqual({ source: "meta", medium: "social" })
    expect(normaliseUtm({})).toBeUndefined()
  })

  it("derives a channel from the medium, then the referrer host, then direct", () => {
    expect(channelFor({ medium: "cpc" })).toBe("paid")
    expect(channelFor({ medium: "newsletter" })).toBe("email")
    expect(channelFor({ medium: "social" })).toBe("social")
    expect(channelFor(undefined, "www.google.com")).toBe("organic")
    expect(channelFor(undefined, "news.ycombinator.com")).toBe("referral")
    expect(channelFor(undefined, "facebook.com")).toBe("social")
    expect(channelFor()).toBe("direct")
  })

  it("normalizes a first touch into one durable acquisition record", () => {
    const touch = normaliseFirstTouch({
      referrer: "https://www.google.com/search?q=atai&token=drop",
      landingPath: "/pricing?utm_source=google",
      timestamp: 1_700_000_000_123,
    })
    expect(touch).toMatchObject({
      referrerHost: "www.google.com",
      landingPath: "/pricing?utm_source=google",
      channel: "organic",
      timestamp: 1_700_000_000_123,
    })
    expect(touch?.referrer).not.toContain("token")
    expect(normaliseFirstTouch({})).toBeUndefined()
  })

  it("bounds geography, click position, scroll and form status", () => {
    expect(normaliseGeo({ country: "gb", region: " England ", city: "London" })).toEqual({
      country: "GB",
      region: "England",
      city: "London",
    })
    expect(normaliseGeo({ country: "GBR" })).toEqual({ country: "GB" })
    expect(normaliseClickPosition({ xPct: 120, yPct: -4 })).toEqual({ xPct: 100, yPct: 0 })
    expect(normaliseScrollDepth(140)).toBe(100)
    expect(normaliseForm({ id: "checkout", status: "abandon" })).toEqual({ id: "checkout", status: "abandon" })
    expect(normaliseForm({ status: "unknown" })).toBeUndefined()
  })

  it("stores revenue in minor units and refuses a bad currency", () => {
    expect(normaliseRevenue({ amount: 19.99, currency: "usd" })).toEqual({ revenueMinor: 1999, currency: "USD" })
    expect(normaliseRevenue({ amount: 10, currency: "US" })).toBeUndefined()
    expect(normaliseRevenue({ amount: -1, currency: "USD" })).toBeUndefined()
  })

  it("drops PII-shaped property keys", () => {
    expect(isPiiLikeKey("email")).toBe(true)
    expect(isPiiLikeKey("customer_email")).toBe(true)
    expect(isPiiLikeKey("plan")).toBe(false)
  })

  it("allows only the exact origins on a publishable key", () => {
    expect(normaliseOrigin("https://Shop.Example/path?q=1")).toBe("https://shop.example")
    expect(originAllowed("https://shop.example", ["https://shop.example"])).toBe(true)
    expect(originAllowed("https://evil.example", ["https://shop.example"])).toBe(false)
    expect(originAllowed("https://anything.example", undefined)).toBe(true)
    expect(originAllowed(null, ["https://shop.example"])).toBe(false)
  })
})
