import { describe, expect, it } from "vitest"

import { SOCIAL_SCHEDULE_MIN_MS, validateSocialPost } from "./validation"

const NOW = 1_700_000_000_000

describe("validateSocialPost", () => {
  it("accepts a plain text post for a text platform", () => {
    expect(validateSocialPost({ mode: "publish", caption: "Hello", platforms: ["linkedin"] }, NOW).ok).toBe(true)
  })

  it("requires media for Instagram and rejects a non-HTTPS image", () => {
    const noMedia = validateSocialPost({ mode: "publish", caption: "Hello", platforms: ["instagram"] }, NOW)
    expect(noMedia.ok).toBe(false)
    expect(noMedia.errors.join(" ")).toContain("image")

    const badMedia = validateSocialPost(
      { mode: "publish", caption: "Hello", platforms: ["instagram"], mediaUrls: ["http://example.com/a.png"] },
      NOW,
    )
    expect(badMedia.ok).toBe(false)
    expect(badMedia.errors.join(" ")).toContain("HTTPS")
  })

  it("enforces each platform's character limit and per-platform override", () => {
    const result = validateSocialPost(
      { mode: "publish", caption: "x".repeat(281), platforms: ["x"], overrides: { x: "short" } },
      NOW,
    )
    expect(result.ok).toBe(true)

    const tooLong = validateSocialPost({ mode: "publish", caption: "x".repeat(281), platforms: ["x"] }, NOW)
    expect(tooLong.ok).toBe(false)
  })

  it("requires a schedule at least five minutes ahead", () => {
    expect(validateSocialPost({ mode: "schedule", caption: "Hi", platforms: ["x"], scheduledFor: NOW + 1000 }, NOW).ok).toBe(false)
    expect(
      validateSocialPost(
        { mode: "schedule", caption: "Hi", platforms: ["x"], scheduledFor: NOW + SOCIAL_SCHEDULE_MIN_MS + 1 },
        NOW,
      ).ok,
    ).toBe(true)
  })

  it("rejects duplicate platforms and empty captions", () => {
    const result = validateSocialPost({ mode: "draft", caption: "  ", platforms: ["x", "x"] }, NOW)
    expect(result.ok).toBe(false)
    expect(result.errors.length).toBeGreaterThan(1)
  })
})
