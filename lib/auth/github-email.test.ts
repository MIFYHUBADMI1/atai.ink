import { afterEach, describe, expect, it, vi } from "vitest"
import { getGitHubPrimaryEmail } from "./github"

const originalFetch = global.fetch

function respond(emails: Array<{ email: string; primary: boolean; verified: boolean }>) {
  vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify(emails), { status: 200 })))
}

describe("getGitHubPrimaryEmail", () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    global.fetch = originalFetch
  })

  it("prefers a verified primary address", async () => {
    respond([{ email: "mira@example.com", primary: true, verified: true }])
    await expect(getGitHubPrimaryEmail("token")).resolves.toBe("mira@example.com")
  })

  it("never returns an unverified primary address", async () => {
    respond([{ email: "attacker@example.com", primary: true, verified: false }])
    await expect(getGitHubPrimaryEmail("token")).resolves.toBeNull()
  })

  it("falls back to another verified address, not an unverified one", async () => {
    respond([
      { email: "primary@example.com", primary: true, verified: false },
      { email: "verified@example.com", primary: false, verified: true },
      { email: "other@example.com", primary: false, verified: false },
    ])
    await expect(getGitHubPrimaryEmail("token")).resolves.toBe("verified@example.com")
  })
})
