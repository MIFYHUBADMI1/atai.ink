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

  it("requires video for YouTube and TikTok, and only one video", () => {
    const noVideo = validateSocialPost({ mode: "publish", caption: "Hello", platforms: ["youtube", "tiktok"] }, NOW)
    expect(noVideo.ok).toBe(false)
    expect(noVideo.errors.join(" ")).toContain("YouTube needs at least one video")
    expect(noVideo.errors.join(" ")).toContain("TikTok needs at least one video")

    const video = "https://cdn.example.com/launch.mp4"
    expect(
      validateSocialPost(
        { mode: "publish", caption: "Hello", platforms: ["youtube", "tiktok"], mediaUrls: [video] },
        NOW,
      ).ok,
    ).toBe(true)

    const tooMany = validateSocialPost(
      { mode: "publish", caption: "Hello", platforms: ["tiktok"], mediaUrls: [video, video] },
      NOW,
    )
    expect(tooMany.ok).toBe(false)
    expect(tooMany.errors.join(" ")).toContain("at most 1 video")
  })

  it("requires a destination for Pinterest, Reddit, Discord and Slack when publishing", () => {
    const image = "https://cdn.example.com/launch.png"
    const cases = [
      { platform: "pinterest" as const, mediaUrls: [image], text: "Pinterest board" },
      { platform: "reddit" as const, mediaUrls: [], text: "Subreddit" },
      { platform: "discord" as const, mediaUrls: [], text: "Discord channel" },
      { platform: "slack" as const, mediaUrls: [], text: "Slack channel" },
    ]
    for (const item of cases) {
      const result = validateSocialPost(
        { mode: "publish", caption: "Hello", platforms: [item.platform], mediaUrls: item.mediaUrls },
        NOW,
      )
      expect(result.ok).toBe(false)
      expect(result.errors.join(" ")).toContain(item.text)
    }

    expect(
      validateSocialPost(
        {
          mode: "publish",
          caption: "Hello",
          platforms: ["pinterest", "reddit", "discord", "slack"],
          mediaUrls: [image],
          settings: {
            pinterest: { boardName: "Product updates" },
            reddit: { subreddit: "r/programming" },
            discord: { channelId: "discord_1" },
            slack: { channelId: "slack_1" },
          },
        },
        NOW,
      ).ok,
    ).toBe(true)
  })

  it("allows a draft without a destination, but still requires its media", () => {
    const image = "https://cdn.example.com/launch.png"
    expect(validateSocialPost({ mode: "draft", caption: "Hello", platforms: ["pinterest"] }, NOW).ok).toBe(false)
    expect(
      validateSocialPost(
        { mode: "draft", caption: "Hello", platforms: ["pinterest"], mediaUrls: [image] },
        NOW,
      ).ok,
    ).toBe(true)
  })

  it("uses the shorter title limit for a YouTube override", () => {
    const video = "https://cdn.example.com/launch.mp4"
    const result = validateSocialPost(
      {
        mode: "publish",
        caption: "Hello",
        platforms: ["youtube"],
        mediaUrls: [video],
        overrides: { youtube: "x".repeat(101) },
      },
      NOW,
    )
    expect(result.ok).toBe(false)
    expect(result.errors.join(" ")).toContain("YouTube allows 100 characters")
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
