import { describe, expect, it } from "vitest"

import { normalizeProviderPost, normalizeSocialAccounts } from "./provider-normalize"

describe("provider normalisation", () => {
  it("reads a team's connected accounts from a nested response", () => {
    const accounts = normalizeSocialAccounts({
      data: {
        socialAccounts: [
          {
            id: "sa_1",
            type: "LINKEDIN",
            username: "atai",
            displayName: "Atai",
            channels: [{ id: "board_1", name: "Product updates" }],
          },
          { socialAccount: { id: "sa_2", type: "TWITTER", username: "atai_x" } },
        ],
      },
    })
    expect(accounts).toEqual([
      expect.objectContaining({
        platform: "linkedin",
        bundleAccountId: "sa_1",
        handle: "atai",
        channels: [{ id: "board_1", name: "Product updates" }],
      }),
      expect.objectContaining({ platform: "x", bundleAccountId: "sa_2", handle: "atai_x" }),
    ])
  })

  it("keeps a flat post whose data is the platform map", () => {
    const post = normalizeProviderPost({
      id: "post_flat",
      status: "POSTED",
      teamId: "team_1",
      data: { INSTAGRAM: { type: "POST", text: "Hello" } },
      socialAccounts: [{ socialAccount: { type: "INSTAGRAM", username: "atai" } }],
    })
    expect(post).toMatchObject({ bundlePostId: "post_flat", status: "POSTED" })
    expect(post.targets).toEqual([expect.objectContaining({ platform: "instagram" })])
  })

  it("reads a posted post's external permalink and posted date", () => {
    const post = normalizeProviderPost({
      data: {
        post: {
          id: "post_1",
          status: "POSTED",
          postedDate: "2026-01-15T10:00:02.341Z",
          externalData: { LINKEDIN: { permalink: "https://linkedin.example/post/1" } },
        },
      },
    })
    expect(post).toMatchObject({
      bundlePostId: "post_1",
      status: "POSTED",
      permalink: "https://linkedin.example/post/1",
    })
    expect(post.postedAt).toBe(Date.parse("2026-01-15T10:00:02.341Z"))
  })

  it("reads an error message from a failed post", () => {
    expect(
      normalizeProviderPost({ id: "post_2", status: "ERROR", error: "Token expired" }),
    ).toMatchObject({ status: "ERROR", error: "Token expired" })
  })

  it("normalises the new provider platform names", () => {
    const accounts = normalizeSocialAccounts({
      accounts: [
        { id: "yt", type: "YOUTUBE" },
        { id: "tt", type: "TIKTOK" },
        { id: "pin", type: "PINTEREST" },
        { id: "rd", type: "REDDIT" },
        { id: "dc", type: "DISCORD" },
        { id: "sl", type: "SLACK" },
        { id: "gb", type: "GOOGLE_BUSINESS" },
        { id: "sc", type: "SNAPCHAT" },
      ],
    })
    expect(accounts.map((account) => account.platform)).toEqual([
      "youtube",
      "tiktok",
      "pinterest",
      "reddit",
      "discord",
      "slack",
      "google_business",
      "snapchat",
    ])
  })

  it("reads per-platform targets from a socialAccounts list", () => {
    const post = normalizeProviderPost({
      id: "post_3",
      status: "POSTED",
      socialAccounts: [{ socialAccount: { type: "INSTAGRAM", username: "atai" } }],
    })
    expect(post.targets).toEqual([expect.objectContaining({ platform: "instagram" })])
  })
})
