import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { BundleSocialError, createTeam, createPost, getPost, listSocialAccounts, uploadFromDataUrl } from "./client"

const originalKey = process.env.BUNDLE_SOCIAL_API_KEY
const originalBase = process.env.BUNDLE_SOCIAL_API_BASE_URL

function response(body: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", ...headers } })
}

describe("bundle.social client", () => {
  beforeEach(() => {
    process.env.BUNDLE_SOCIAL_API_KEY = "test_key"
    process.env.BUNDLE_SOCIAL_API_BASE_URL = "https://bundle.example/api/v1"
  })
  afterEach(() => {
    vi.unstubAllGlobals()
    if (originalKey === undefined) delete process.env.BUNDLE_SOCIAL_API_KEY
    else process.env.BUNDLE_SOCIAL_API_KEY = originalKey
    if (originalBase === undefined) delete process.env.BUNDLE_SOCIAL_API_BASE_URL
    else process.env.BUNDLE_SOCIAL_API_BASE_URL = originalBase
  })

  it("sends the API key and returns a team id", async () => {
    const fetchMock = vi.fn(async () => response({ id: "team_1" }))
    vi.stubGlobal("fetch", fetchMock)

    await expect(createTeam("Acme")).resolves.toEqual({ teamId: "team_1", organizationId: undefined })
    expect(fetchMock).toHaveBeenCalledTimes(1)
    const [url, init] = fetchMock.mock.calls[0] as unknown as [URL, RequestInit]
    expect(String(url)).toBe("https://bundle.example/api/v1/team/")
    expect((init.headers as Record<string, string>)["x-api-key"]).toBe("test_key")
  })

  it("retries a 429 once and then succeeds", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(response({ message: "slow down" }, 429, { "retry-after": "0" }))
      .mockResolvedValueOnce(response({ data: { accounts: [{ id: "a1", type: "LINKEDIN" }] } }))
    vi.stubGlobal("fetch", fetchMock)

    await expect(listSocialAccounts("team_1")).resolves.toMatchObject({ data: { accounts: [{ id: "a1" }] } })
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it("uploads an inline image through the multipart endpoint", async () => {
    const fetchMock = vi.fn(async () => response({ id: "upload_1", url: "https://cdn.example/image.png" }))
    vi.stubGlobal("fetch", fetchMock)

    await expect(
      uploadFromDataUrl({ teamId: "team_1", dataUrl: "data:image/png;base64,aGVsbG8=" }),
    ).resolves.toEqual({ uploadId: "upload_1", url: "https://cdn.example/image.png" })
    const [url, init] = fetchMock.mock.calls[0] as unknown as [URL, RequestInit]
    expect(String(url)).toBe("https://bundle.example/api/v1/upload/")
    expect(init.body).toBeInstanceOf(FormData)
    expect((init.headers as Record<string, string>)["content-type"]).toBeUndefined()
  })

  it("throws a typed error with the provider message", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => response({ error: { code: "BAD_POST", message: "Text is too long" } }, 422)))

    await expect(getPost("post_1")).rejects.toMatchObject({ status: 422, code: "BAD_POST", message: "Text is too long" })
  })

  it("refuses to call the provider without a key", async () => {
    delete process.env.BUNDLE_SOCIAL_API_KEY
    await expect(createPost({} as never)).rejects.toBeInstanceOf(BundleSocialError)
  })
})
