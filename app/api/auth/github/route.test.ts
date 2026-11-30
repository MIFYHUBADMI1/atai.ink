import { beforeEach, describe, expect, it, vi } from "vitest"

const state = vi.hoisted(() => ({
  currentUser: null as null | { id: string },
  cookie: undefined as undefined | { name: string; value: string; options: unknown },
}))

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: () => undefined,
    set: (name: string, value: string, options: unknown) => { state.cookie = { name, value, options } },
  }),
}))

vi.mock("@/lib/auth/github", () => ({
  buildGitHubAuthUrl: (stateValue: string) => `https://github.com/login/oauth/authorize?state=${encodeURIComponent(stateValue)}`,
}))

vi.mock("@/lib/auth/session", () => ({
  getCurrentUser: vi.fn(async () => state.currentUser),
}))

vi.mock("@/lib/env", () => ({ getAppUrl: () => "https://atai.ink" }))

import { GET } from "./route"

describe("GitHub OAuth start", () => {
  beforeEach(() => {
    state.currentUser = { id: "user_current" }
    state.cookie = undefined
  })

  it("marks the state as a connect intent when connecting from settings or a builder", async () => {
    const response = await GET(new Request(
      "https://atai.ink/api/auth/github?connect=1&next=%2Fbusiness%2Fbiz_1%2Fbuilder%3Fconnect%3Dgithub_copilot%26github%3Dconnected",
    ))

    expect(response.status).toBe(307)
    expect(state.cookie?.name).toBe("Atai_github_oauth_state")
    expect(state.cookie?.value.endsWith(".connect")).toBe(true)
  })

  it("stores a sanitized next path in the OAuth state", async () => {
    const response = await GET(new Request("https://atai.ink/api/auth/github?next=https%3A%2F%2Fevil.example%2F"))
    expect(response.status).toBe(307)
    const encoded = state.cookie?.value.split(".")[1]
    expect(Buffer.from(encoded!, "base64url").toString("utf8")).toBe("/dashboard")
  })

  it("rejects a newline trick before it reaches the callback", async () => {
    await GET(new Request("https://atai.ink/api/auth/github?next=%2F%0A%2F%2Fevil.example%2F"))
    const encoded = state.cookie?.value.split(".")[1]
    expect(Buffer.from(encoded!, "base64url").toString("utf8")).toBe("/dashboard")
  })

  it("sends a signed-out visitor to login rather than starting a connect flow", async () => {
    state.currentUser = null

    const response = await GET(new Request("https://atai.ink/api/auth/github?connect=1&next=%2Fbusiness%2Fbiz_1%2Fbuilder"))

    expect(response.headers.get("location")).toBe(
      "https://atai.ink/login?next=%2Fbusiness%2Fbiz_1%2Fbuilder",
    )
  })
})
