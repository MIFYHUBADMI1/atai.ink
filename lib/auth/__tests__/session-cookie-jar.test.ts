import { beforeEach, describe, expect, it, vi } from "vitest"

const state = vi.hoisted(() => ({
  request: null as Request | null,
  deleteMany: vi.fn(),
}))

vi.mock("server-only", () => ({}))
vi.mock("next/headers", () => ({
  headers: vi.fn(async () => state.request!.headers),
  cookies: vi.fn(async () => ({
    get: vi.fn(),
    getAll: vi.fn(() => []),
    set: vi.fn(),
    delete: vi.fn(),
  })),
}))
vi.mock("@/lib/db/collections", () => ({
  sessionsCol: vi.fn(async () => ({ deleteMany: state.deleteMany })),
}))

import { destroyCurrentSession } from "../session"
import { hashToken } from "../crypto"

describe("destroyCurrentSession reads the raw Cookie header", () => {
  beforeEach(() => {
    state.deleteMany.mockReset()
    state.request = new Request("https://atai.ink/api/auth/logout", {
      headers: {
        host: "atai.ink",
        "x-forwarded-proto": "https",
        // A legacy host-only cookie and the current domain cookie share a
        // name. Next's RequestCookies would return only one of them.
        cookie: "Atai_session=legacy-host-token; Atai_session=current-domain-token",
      },
    })
  })

  it("revokes every session token the browser actually sent", async () => {
    const headers = await destroyCurrentSession()

    expect(state.deleteMany).toHaveBeenCalledWith({
      tokenHash: {
        $in: [hashToken("legacy-host-token"), hashToken("current-domain-token")],
      },
    })
    // Both variants are cleared, not only the one the name-keyed jar exposed.
    expect(headers.filter((header) => header.startsWith("Atai_session=;"))).toHaveLength(2)
    expect(headers.some((header) => header.startsWith("Atai_demo=;"))).toBe(true)
  })
})
