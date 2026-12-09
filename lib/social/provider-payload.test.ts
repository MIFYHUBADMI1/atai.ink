import { describe, expect, it } from "vitest"

import { buildProviderPostData, normalizeSubreddit } from "./provider-payload"

const caption = "Launch day\nA longer description for the post."

describe("buildProviderPostData", () => {
  it("gives YouTube a title and a description", () => {
    const data = buildProviderPostData(
      { mode: "publish", caption, platforms: ["youtube"] },
      ["upload_1"],
    )
    expect(data.youtube).toEqual({
      type: "VIDEO",
      text: "Launch day",
      description: caption,
      privacy: "PUBLIC",
      uploadIds: ["upload_1"],
    })
  })

  it("uses the YouTube override as the title", () => {
    const data = buildProviderPostData(
      { mode: "publish", caption, platforms: ["youtube"], overrides: { youtube: "A custom title" } },
      ["upload_1"],
    )
    expect(data.youtube).toMatchObject({ text: "A custom title", description: caption })
  })

  it("gives TikTok a video payload with public privacy", () => {
    const data = buildProviderPostData(
      { mode: "publish", caption, platforms: ["tiktok"] },
      ["upload_1"],
    )
    expect(data.tiktok).toEqual({
      type: "VIDEO",
      text: caption,
      privacy: "PUBLIC_TO_EVERYONE",
      uploadIds: ["upload_1"],
    })
  })

  it("sends the Pinterest board and title", () => {
    const data = buildProviderPostData(
      {
        mode: "publish",
        caption,
        platforms: ["pinterest"],
        settings: { pinterest: { boardName: "Product updates" } },
      },
      ["upload_1"],
    )
    expect(data.pinterest).toEqual({
      boardName: "Product updates",
      text: "Launch day",
      description: caption,
      uploadIds: ["upload_1"],
    })
  })

  it("sends the Reddit subreddit and title", () => {
    const data = buildProviderPostData(
      {
        mode: "publish",
        caption,
        platforms: ["reddit"],
        settings: { reddit: { subreddit: "programming" } },
      },
      ["upload_1"],
    )
    expect(data.reddit).toEqual({
      sr: "r/programming",
      text: "Launch day",
      description: caption,
      uploadIds: ["upload_1"],
    })
    expect(normalizeSubreddit("r/programming")).toBe("r/programming")
    expect(normalizeSubreddit("/r/programming")).toBe("r/programming")
  })

  it("sends channel ids for Discord and Slack", () => {
    const data = buildProviderPostData(
      {
        mode: "publish",
        caption,
        platforms: ["discord", "slack"],
        settings: { discord: { channelId: "discord_1" }, slack: { channelId: "slack_1" } },
      },
      [],
    )
    expect(data.discord).toEqual({ channelId: "discord_1", text: caption })
    expect(data.slack).toEqual({ channelId: "slack_1", text: caption })
  })

  it("gives Google Business and Snapchat their required types", () => {
    const data = buildProviderPostData(
      { mode: "publish", caption, platforms: ["google_business", "snapchat"] },
      ["upload_1"],
    )
    expect(data.google_business).toEqual({ text: caption, topicType: "STANDARD", uploadIds: ["upload_1"] })
    expect(data.snapchat).toEqual({ type: "STORY", text: caption, uploadIds: ["upload_1"] })
  })

  it("keeps the generic payload for text-first platforms", () => {
    const data = buildProviderPostData({ mode: "publish", caption, platforms: ["linkedin", "x"] }, [])
    expect(data.linkedin).toEqual({ text: caption })
    expect(data.x).toEqual({ text: caption })
  })
})
