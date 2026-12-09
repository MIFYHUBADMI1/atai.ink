import { describe, expect, it } from "vitest"

import { SOCIAL_PLATFORM_DEFINITIONS, isSocialPlatform, normalizeSocialPlatform, platformLabel, providerPlatform } from "./platforms"
import { SOCIAL_PLATFORMS } from "@/lib/types/social"

describe("social platforms", () => {
  it("covers all 15 bundle.social publishing networks", () => {
    expect(SOCIAL_PLATFORMS).toHaveLength(15)
    for (const platform of SOCIAL_PLATFORMS) {
      expect(SOCIAL_PLATFORM_DEFINITIONS[platform].label).toBeTruthy()
    }
  })

  it("accepts the supported platforms and their legacy provider names", () => {
    expect(isSocialPlatform("linkedin")).toBe(true)
    expect(isSocialPlatform("myspace")).toBe(false)
    expect(normalizeSocialPlatform("Twitter")).toBe("x")
    expect(normalizeSocialPlatform("TWITTER/X")).toBe("x")
    expect(normalizeSocialPlatform("linked_in")).toBe("linkedin")
    expect(normalizeSocialPlatform("fb")).toBe("facebook")
    expect(normalizeSocialPlatform("ig")).toBe("instagram")
    expect(normalizeSocialPlatform("YOUTUBE")).toBe("youtube")
    expect(normalizeSocialPlatform("TikTok")).toBe("tiktok")
    expect(normalizeSocialPlatform("Google Business")).toBe("google_business")
    expect(normalizeSocialPlatform("gbp")).toBe("google_business")
    expect(normalizeSocialPlatform("snap")).toBe("snapchat")
    expect(normalizeSocialPlatform("Pinterest")).toBe("pinterest")
    expect(normalizeSocialPlatform("Reddit")).toBe("reddit")
    expect(normalizeSocialPlatform("Discord")).toBe("discord")
    expect(normalizeSocialPlatform("Slack")).toBe("slack")
  })

  it("has a human label and the provider enum for every supported platform", () => {
    expect(platformLabel("x")).toBe("X")
    expect(platformLabel("linkedin")).toBe("LinkedIn")
    expect(platformLabel("google_business")).toBe("Google Business")
    expect(providerPlatform("x")).toBe("TWITTER")
    expect(providerPlatform("linkedin")).toBe("LINKEDIN")
    expect(providerPlatform("google_business")).toBe("GOOGLE_BUSINESS")
    expect(providerPlatform("snapchat")).toBe("SNAPCHAT")
  })
})
