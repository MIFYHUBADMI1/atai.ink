import { beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  jar: {
    get: vi.fn(),
    set: vi.fn(),
    delete: vi.fn(),
  },
  collection: {
    createIndex: vi.fn(async () => "index"),
    updateOne: vi.fn(async () => ({ acknowledged: true })),
    findOne: vi.fn(async () => null),
    deleteOne: vi.fn(async () => ({ deletedCount: 0 })),
  },
}))

vi.mock("next/headers", () => ({ cookies: async () => mocks.jar }))
vi.mock("@/lib/db/mongodb", () => ({
  getDb: async () => ({ collection: () => mocks.collection }),
}))
vi.mock("@/lib/auth/crypto", () => ({ generateToken: () => "pending-token" }))

import { PENDING_TOKEN_COOKIE, savePendingStartServer } from "./pending-store"

beforeEach(() => {
  vi.clearAllMocks()
  mocks.jar.get.mockReturnValue(undefined)
})

describe("savePendingStartServer cookie security", () => {
  it("marks the pending-start cookie Secure when the request is HTTPS", async () => {
    await savePendingStartServer({ prompt: "Build a clinic", href: "/start" }, "user_1", { secure: true })

    expect(mocks.jar.set).toHaveBeenCalledWith(
      PENDING_TOKEN_COOKIE,
      "pending-token",
      expect.objectContaining({ httpOnly: true, sameSite: "lax", secure: true, path: "/" }),
    )
  })

  it("leaves the cookie non-Secure on local HTTP", async () => {
    await savePendingStartServer({ prompt: "Build a clinic", href: "/start" }, "user_1", { secure: false })

    expect(mocks.jar.set).toHaveBeenCalledWith(
      PENDING_TOKEN_COOKIE,
      "pending-token",
      expect.objectContaining({ secure: false }),
    )
  })
})
