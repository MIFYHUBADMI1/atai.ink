import { describe, expect, it } from "vitest"
import { OAUTH_MARKER_PARAM, withOAuthLanding } from "./oauth-landing"

describe("withOAuthLanding", () => {
  it("adds the auth signal and nonce to a plain path", () => {
    expect(withOAuthLanding("/dashboard", "abc")).toBe("/dashboard?auth=oauth&oauth=abc")
  })

  it("keeps an existing query string and hash", () => {
    expect(withOAuthLanding("/projects?tab=live#top", "abc")).toBe("/projects?tab=live&auth=oauth&oauth=abc#top")
  })

  it("uses the shared marker parameter name", () => {
    expect(withOAuthLanding("/", "abc")).toContain(`${OAUTH_MARKER_PARAM}=abc`)
  })
})
