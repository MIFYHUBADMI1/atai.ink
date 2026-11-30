import { beforeEach, describe, expect, it, vi } from "vitest"

const state = vi.hoisted(() => ({
  cookie: "",
  currentUser: null as null | { id: string; githubId?: string },
  profile: { githubId: "gh_mira", login: "mira", email: "mira@example.com", name: "Mira" },
  primaryEmail: "mira@example.com" as string | null,
  emailUser: null as null | { id: string; githubId?: string },
}))

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => name === "Atai_github_oauth_state" ? { value: state.cookie } : undefined,
    delete: vi.fn(),
    set: vi.fn(),
  }),
}))

vi.mock("@/lib/auth/github", () => ({
  exchangeGitHubCode: vi.fn(async () => ({ accessToken: "gh-token" })),
  getGitHubProfile: vi.fn(async () => state.profile),
  getGitHubPrimaryEmail: vi.fn(async () => state.primaryEmail),
}))

vi.mock("@/lib/auth/users", () => ({
  findUserByGitHubId: vi.fn(async () => null),
  findUserByEmail: vi.fn(async () => state.emailUser),
  createGitHubUser: vi.fn(),
  linkGitHubToUser: vi.fn(),
  linkGitHubIdentity: vi.fn(),
  updateGitHubToken: vi.fn(),
  touchLastLogin: vi.fn(),
}))

vi.mock("@/lib/auth/session", () => ({
  createSession: vi.fn(),
  setSessionCookie: vi.fn(),
  sessionLimitReached: vi.fn(async () => false),
  getCurrentUser: vi.fn(async () => state.currentUser),
}))

vi.mock("@/lib/env", () => ({ getAppUrl: () => "https://atai.ink" }))
vi.mock("@/lib/logging/logger", () => ({ logger: { error: vi.fn() } }))
vi.mock("@/lib/referrals/referrals", () => ({ captureReferral: vi.fn() }))

import { GET } from "./route"
import { findUserByEmail, findUserByGitHubId, linkGitHubIdentity, linkGitHubToUser } from "@/lib/auth/users"

function stateFor(next: string, intent?: "connect") {
  return `nonce.${Buffer.from(next).toString("base64url")}${intent ? `.${intent}` : ""}`
}

describe("GitHub OAuth callback connect mode", () => {
  beforeEach(() => {
    state.currentUser = { id: "user_current" }
    state.profile = { githubId: "gh_mira", login: "mira", email: "mira@example.com", name: "Mira" }
    state.primaryEmail = "mira@example.com"
    state.emailUser = null
    vi.mocked(findUserByGitHubId).mockResolvedValue(null)
    vi.mocked(findUserByEmail).mockImplementation(async () => state.emailUser)
    vi.mocked(linkGitHubIdentity).mockResolvedValue(undefined)
    vi.mocked(linkGitHubToUser).mockResolvedValue(undefined)
  })

  it("links GitHub to the signed-in account and returns to the builder", async () => {
    const next = "/business/biz_1/builder?connect=github_copilot&github=connected"
    state.cookie = stateFor(next, "connect")

    const response = await GET(new Request(`https://atai.ink/api/auth/github/callback?code=code&state=${encodeURIComponent(state.cookie)}`))

    expect(response.headers.get("location")).toBe(`https://atai.ink${next}`)
    expect(linkGitHubIdentity).toHaveBeenCalledWith("user_current", "gh_mira", "mira", "gh-token", undefined)
  })

  it("refuses a GitHub identity that belongs to another Atai account", async () => {
    const next = "/business/biz_1/builder?connect=github_copilot&github=connected"
    state.cookie = stateFor(next, "connect")
    vi.mocked(findUserByGitHubId).mockResolvedValue({ id: "user_other" } as never)

    const response = await GET(new Request(`https://atai.ink/api/auth/github/callback?code=code&state=${encodeURIComponent(state.cookie)}`))

    expect(response.headers.get("location")).toBe(
      "https://atai.ink/business/biz_1/builder?connect=github_copilot&github=already_linked",
    )
    expect(linkGitHubIdentity).not.toHaveBeenCalled()
  })

  it("refuses to sign in with a public email GitHub has not verified", async () => {
    state.primaryEmail = null
    state.cookie = stateFor("/dashboard")

    const response = await GET(new Request(`https://atai.ink/api/auth/github/callback?code=code&state=${encodeURIComponent(state.cookie)}`))

    expect(response.headers.get("location")).toBe("https://atai.ink/login?error=github_no_email")
    expect(findUserByEmail).not.toHaveBeenCalled()
  })

  it("refuses to link an email already bound to a different GitHub account", async () => {
    state.emailUser = { id: "user_email", githubId: "gh_other" }
    state.cookie = stateFor("/dashboard")

    const response = await GET(new Request(`https://atai.ink/api/auth/github/callback?code=code&state=${encodeURIComponent(state.cookie)}`))

    expect(response.headers.get("location")).toBe("https://atai.ink/login?error=github_already_linked")
    expect(linkGitHubToUser).not.toHaveBeenCalled()
  })

  it("asks for a session instead of creating one when connect mode has no signed-in user", async () => {
    const next = "/business/biz_1/builder?connect=github_copilot&github=connected"
    state.cookie = stateFor(next, "connect")
    state.currentUser = null

    const response = await GET(new Request(`https://atai.ink/api/auth/github/callback?code=code&state=${encodeURIComponent(state.cookie)}`))

    expect(response.headers.get("location")).toBe(
      `https://atai.ink/login?error=github_connect_login_required&next=${encodeURIComponent(next)}`,
    )
    expect(linkGitHubIdentity).not.toHaveBeenCalled()
  })
})
