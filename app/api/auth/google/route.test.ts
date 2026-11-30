import { beforeEach, describe, expect, it, vi } from "vitest"

const state = vi.hoisted(() => ({
  cookie: undefined as undefined | { name: string; value: string },
}))

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: () => undefined,
    set: (name: string, value: string) => { state.cookie = { name, value } },
  }),
}))
vi.mock("@/lib/auth/google", () => ({
  buildGoogleAuthUrl: (nonce: string) => `https://accounts.google.com/o/oauth2/auth?state=${nonce}`,
}))

import { GET } from "./route"

describe("Google OAuth start", () => {
  beforeEach(() => {
    state.cookie = undefined
  })

  it("stores a sanitized next path in the OAuth state", async () => {
    const response = await GET(new Request("https://atai.ink/api/auth/google?next=https%3A%2F%2Fevil.example%2F"))
    expect(response.status).toBe(307)
    const encoded = state.cookie?.value.split(".")[1]
    expect(Buffer.from(encoded!, "base64url").toString("utf8")).toBe("/workspace")
  })

  it("marks a connect intent without trusting the typed path", async () => {
    await GET(new Request("https://atai.ink/api/auth/google?connect=1&next=%2F%0A%2F%2Fevil.example%2F"))
    expect(state.cookie?.value.endsWith(".connect")).toBe(true)
    const encoded = state.cookie?.value.split(".")[1]
    expect(Buffer.from(encoded!, "base64url").toString("utf8")).toBe("/workspace")
  })
})
