import { afterEach, describe, expect, it } from "vitest"

import { isSocialPublishingEnabledForUser } from "./flags"

const original = {
  enabled: process.env.SOCIAL_PUBLISHING_ENABLED,
  percent: process.env.SOCIAL_PUBLISHING_ROLLOUT_PERCENT,
}

function restore(name: string, value: string | undefined) {
  if (value === undefined) delete process.env[name]
  else process.env[name] = value
}

afterEach(() => {
  restore("SOCIAL_PUBLISHING_ENABLED", original.enabled)
  restore("SOCIAL_PUBLISHING_ROLLOUT_PERCENT", original.percent)
})

describe("social publishing rollout", () => {
  it("is on by default and can be killed", () => {
    delete process.env.SOCIAL_PUBLISHING_ENABLED
    delete process.env.SOCIAL_PUBLISHING_ROLLOUT_PERCENT
    expect(isSocialPublishingEnabledForUser("u1")).toBe(true)

    process.env.SOCIAL_PUBLISHING_ENABLED = "false"
    expect(isSocialPublishingEnabledForUser("u1")).toBe(false)
  })

  it("keeps the same account in or out for a percentage rollout", () => {
    process.env.SOCIAL_PUBLISHING_ENABLED = ""
    process.env.SOCIAL_PUBLISHING_ROLLOUT_PERCENT = "50"
    const first = isSocialPublishingEnabledForUser("stable-user")
    for (let i = 0; i < 5; i += 1) {
      expect(isSocialPublishingEnabledForUser("stable-user")).toBe(first)
    }

    process.env.SOCIAL_PUBLISHING_ROLLOUT_PERCENT = "0"
    expect(isSocialPublishingEnabledForUser("stable-user")).toBe(false)
    process.env.SOCIAL_PUBLISHING_ROLLOUT_PERCENT = "100"
    expect(isSocialPublishingEnabledForUser("stable-user")).toBe(true)
  })
})
