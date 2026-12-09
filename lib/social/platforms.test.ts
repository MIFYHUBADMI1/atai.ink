import { describe, expect, it } from "vitest"

import { isSocialPlatform, normalizeSocialPlatform, platformLabel, providerPlatform } from "./platforms"

describe("social platforms", () => {
  it("accepts the supported platforms and their legacy provider names", () => {
    expect(isSocialPlatform("linkedin")).toBe(true)
    expect(isSocialPlatform("myspace")).toBe(false)
    expect(normalizeSocialPlatform("Twitter")).toBe("x")
    expect(normalizeSocialPlatform("TWITTER/X")).toBe("x")
    expect(normalizeSocialPlatform("linked_in")).toBe("linkedin")
    expect(normalizeSocialPlatform("fb")).toBe("facebook")
    expect(normalizeSocialPlatform("ig")).toBe("instagram")
  })

  it("has a human label and the provider enum for every supported platform", () => {
    expect(platformLabel("x")).toBe("X")
    expect(platformLabel("linkedin")).toBe("LinkedIn")
    expect(providerPlatform("x")).toBe("TWITTER")
    expect(providerPlatform("linkedin")).toBe("LINKEDIN")
  })
})
