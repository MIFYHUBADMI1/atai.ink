import type { Collection } from "mongodb"
import type { UserDoc } from "@/lib/types/db"

export const OAUTH_IDENTITY_INDEXES = {
  googleId: "users_google_id_unique",
  githubId: "users_github_id_unique",
} as const

export type OAuthIdentityField = keyof typeof OAUTH_IDENTITY_INDEXES

export interface DuplicateOAuthIdentity {
  field: OAuthIdentityField
  value: string
  userIds: string[]
}

const FIELDS: OAuthIdentityField[] = ["googleId", "githubId"]

/** Pure grouping used by the database preflight and its unit tests. */
export function groupDuplicateOAuthIdentities(
  docs: Array<Pick<UserDoc, "id" | "googleId" | "githubId">>,
): DuplicateOAuthIdentity[] {
  const seen = new Map<string, Set<string>>()
  for (const doc of docs) {
    for (const field of FIELDS) {
      const value = doc[field]
      if (typeof value !== "string" || !value) continue
      const key = `${field}\u0000${value}`
      const ids = seen.get(key) ?? new Set<string>()
      ids.add(doc.id)
      seen.set(key, ids)
    }
  }

  return [...seen.entries()]
    .filter(([, ids]) => ids.size > 1)
    .map(([key, ids]) => {
      const [field, value] = key.split("\u0000") as [OAuthIdentityField, string]
      return { field, value, userIds: [...ids].sort() }
    })
}

/** Read-only duplicate check. Run before deploying the unique indexes. */
export async function findDuplicateOAuthIdentities(
  users: Pick<Collection<UserDoc>, "aggregate">,
): Promise<DuplicateOAuthIdentity[]> {
  const duplicates: DuplicateOAuthIdentity[] = []
  for (const field of FIELDS) {
    const rows = await users.aggregate<{ _id: string; userIds: string[]; count: number }>([
      { $match: { [field]: { $type: "string", $ne: "" } } },
      { $group: { _id: `$${field}`, userIds: { $addToSet: "$id" }, count: { $sum: 1 } } },
      { $match: { count: { $gt: 1 } } },
    ]).toArray()
    for (const row of rows) {
      duplicates.push({ field, value: row._id, userIds: [...row.userIds].sort() })
    }
  }
  return duplicates
}

/**
 * Create the unique partial indexes that make a concurrent OAuth link lose
 * deterministically instead of attaching one identity to two accounts.
 *
 * The preflight is deliberately separate from the index build: duplicate rows
 * must be resolved by an operator, not silently unlinked. When duplicates
 * exist the indexes are skipped and the report says exactly which accounts
 * collide; `npm run check:oauth-identities` prints the same report.
 */
export async function ensureOAuthIdentityIndexes(
  users: Collection<UserDoc>,
): Promise<{ created: boolean; duplicates: DuplicateOAuthIdentity[]; error?: unknown }> {
  let duplicates: DuplicateOAuthIdentity[] = []
  try {
    duplicates = await findDuplicateOAuthIdentities(users)
  } catch (error) {
    return { created: false, duplicates: [], error }
  }
  if (duplicates.length > 0) {
    console.error(
      "[v0] oauth identity indexes skipped: duplicate identities must be resolved first",
      JSON.stringify(duplicates),
    )
    return { created: false, duplicates }
  }

  try {
    await users.createIndex(
      { googleId: 1 },
      {
        unique: true,
        partialFilterExpression: { googleId: { $gt: "" } },
        name: OAUTH_IDENTITY_INDEXES.googleId,
      },
    )
    await users.createIndex(
      { githubId: 1 },
      {
        unique: true,
        partialFilterExpression: { githubId: { $gt: "" } },
        name: OAUTH_IDENTITY_INDEXES.githubId,
      },
    )
    return { created: true, duplicates: [] }
  } catch (error) {
    return { created: false, duplicates: [], error }
  }
}
