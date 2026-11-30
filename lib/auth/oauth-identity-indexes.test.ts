import { describe, expect, it, vi } from "vitest"
import type { Collection } from "mongodb"
import type { UserDoc } from "@/lib/types/db"
import {
  ensureOAuthIdentityIndexes,
  findDuplicateOAuthIdentities,
  groupDuplicateOAuthIdentities,
} from "./oauth-identity-indexes"

function fakeUsers(options: { duplicates?: Record<string, Array<{ _id: string; userIds: string[]; count: number }>> } = {}) {
  const createIndex = vi.fn(async () => "index")
  const aggregate = vi.fn((pipeline: unknown[]) => {
    const match = (pipeline[0] as { $match: Record<string, unknown> }).$match
    const field = Object.keys(match)[0]
    return { toArray: async () => options.duplicates?.[field] ?? [] }
  })
  return { collection: { createIndex, aggregate } as unknown as Collection<UserDoc>, createIndex, aggregate }
}

describe("groupDuplicateOAuthIdentities", () => {
  it("reports one group per duplicated identity and ignores missing or empty values", () => {
    const duplicates = groupDuplicateOAuthIdentities([
      { id: "u1", googleId: "google-1", githubId: "gh-1" },
      { id: "u2", googleId: "google-1", githubId: "" },
      { id: "u3", googleId: "google-2", githubId: "gh-1" },
      { id: "u4" },
    ])

    expect(duplicates).toEqual([
      { field: "googleId", value: "google-1", userIds: ["u1", "u2"] },
      { field: "githubId", value: "gh-1", userIds: ["u1", "u3"] },
    ])
  })
})

describe("findDuplicateOAuthIdentities", () => {
  it("queries both identity fields and returns the duplicate groups", async () => {
    const users = fakeUsers({
      duplicates: {
        googleId: [{ _id: "google-1", userIds: ["u2", "u1"], count: 2 }],
        githubId: [{ _id: "gh-1", userIds: ["u3", "u1"], count: 2 }],
      },
    })

    await expect(findDuplicateOAuthIdentities(users.collection)).resolves.toEqual([
      { field: "googleId", value: "google-1", userIds: ["u1", "u2"] },
      { field: "githubId", value: "gh-1", userIds: ["u1", "u3"] },
    ])
  })
})

describe("ensureOAuthIdentityIndexes", () => {
  it("creates both unique sparse indexes when no duplicates exist", async () => {
    const users = fakeUsers()

    await expect(ensureOAuthIdentityIndexes(users.collection)).resolves.toEqual({ created: true, duplicates: [] })
    expect(users.createIndex).toHaveBeenCalledWith(
      { googleId: 1 },
      { unique: true, partialFilterExpression: { googleId: { $gt: "" } }, name: "users_google_id_unique" },
    )
    expect(users.createIndex).toHaveBeenCalledWith(
      { githubId: 1 },
      { unique: true, partialFilterExpression: { githubId: { $gt: "" } }, name: "users_github_id_unique" },
    )
  })

  it("skips the unique indexes while duplicate identities remain", async () => {
    const users = fakeUsers({
      duplicates: { googleId: [{ _id: "google-1", userIds: ["u1", "u2"], count: 2 }] },
    })

    const result = await ensureOAuthIdentityIndexes(users.collection)

    expect(result.created).toBe(false)
    expect(result.duplicates).toEqual([{ field: "googleId", value: "google-1", userIds: ["u1", "u2"] }])
    expect(users.createIndex).not.toHaveBeenCalled()
  })
})
