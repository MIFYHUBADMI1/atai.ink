/**
 * Read-only preflight for the OAuth identity unique indexes.
 *
 * Run before deploying the unique indexes:
 *   npm run check:oauth-identities
 *
 * Exits 1 when two active users share a googleId or githubId. Resolve those
 * accounts deliberately (support review) before the index build can succeed.
 */
import { getDb, closeMongoClient } from "@/lib/db/mongodb"
import { findDuplicateOAuthIdentities } from "@/lib/auth/oauth-identity-indexes"
import type { UserDoc } from "@/lib/types/db"

async function main() {
  const db = await getDb()
  const duplicates = await findDuplicateOAuthIdentities(
    db.collection<UserDoc>("users"),
  )

  if (duplicates.length === 0) {
    console.log("No duplicate OAuth identities found.")
    return
  }

  console.error(`Found ${duplicates.length} duplicate OAuth identity group(s):`)
  for (const duplicate of duplicates) {
    console.error(`  ${duplicate.field}=${duplicate.value}: ${duplicate.userIds.join(", ")}`)
  }
  process.exitCode = 1
}

main()
  .catch((error) => {
    console.error("OAUTH IDENTITY CHECK FAILED:", error)
    process.exitCode = 1
  })
  .finally(async () => {
    await closeMongoClient()
  })
