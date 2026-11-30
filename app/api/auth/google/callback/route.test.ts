import { beforeEach, describe, expect, it, vi } from "vitest"

const state = vi.hoisted(() => ({
  cookie: "",
  profile: {
    googleId: "google_mira",
    email: "mira@example.com",
    name: "Mira",
    emailVerified: true,
    imageUrl: undefined as string | undefined,
  },
  created: vi.fn(),
  emailUser: null as null | { id: string; googleId?: string },
}))

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => name === "Atai_oauth_state" ? { value: state.cookie } : undefined,
    delete: vi.fn(),
    set: vi.fn(),
  }),
}))
vi.mock("@/lib/auth/google", () => ({
  exchangeGoogleCode: vi.fn(async () => state.profile),
}))
vi.mock("@/lib/auth/users", () => ({
  findUserByEmail: vi.fn(async () => state.emailUser),
  findUserByGoogleId: vi.fn(async () => null),
  createGoogleUser: state.created,
  linkGoogleToUser: vi.fn(),
  linkGoogleIdentity: vi.fn(),
  linkGoogleIdentity: vi.fn(),
  touchLastLogin: vi.fn(),
}))
vi.mock("@/lib/auth/session", () => ({
  createSession: vi.fn(),
  setSessionCookie: vi.fn(async () => []),
  sessionLimitReached: vi.fn(async () => false),
  getCurrentUser: vi.fn(async () => null),
}))
vi.mock("@/lib/auth/session-verification", () => ({
  issueSessionVerificationCode: vi.fn(async () => ({ status: "unconfigured" })),
}))
vi.mock("@/lib/env", () => ({ getAppUrl: () => "https://atai.ink" }))
vi.mock("@/lib/logging/logger", () => ({ logger: { error: vi.fn() } }))
vi.mock("@/lib/referrals/referrals", () => ({ captureReferral: vi.fn() }))

import { GET } from "./route"

function stateFor(next: string) {
  return `nonce.${Buffer.from(next).toString("base64url")}`
}

describe("Google OAuth callback email verification", () => {
  beforeEach(() => {
    state.profile.emailVerified = true
    state.created.mockReset()
    state.emailUser = null
    state.cookie = stateFor("/dashboard")
  })

  it("refuses to replace a different Google identity on the same email", async () => {
    state.emailUser = { id: "user_email", googleId: "google_other" }

    const response = await GET(new Request(`https://atai.ink/api/auth/google/callback?code=code&state=${encodeURIComponent(state.cookie)}`))

    expect(response.headers.get("location")).toBe("https://atai.ink/login?error=google_already_linked")
    expect(state.created).not.toHaveBeenCalled()
  })

  it("rejects an unverified Google identity before creating an account", async () => {
    state.profile.emailVerified = false

    const response = await GET(new Request(`https://atai.ink/api/auth/google/callback?code=code&state=${encodeURIComponent(state.cookie)}`))

    expect(response.headers.get("location")).toBe("https://atai.ink/login?error=google_email_unverified")
    expect(state.created).not.toHaveBeenCalled()
  })
})
