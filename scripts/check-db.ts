/**
 * Diagnose the database connection with this deployment's own credentials.
 *
 *   npm run check:db
 *   MONGODB_URI='mongodb+srv://…' npm run check:db
 *
 * Connects with the same options the app uses, runs the replica-set readiness
 * check, and prints the classification plus the driver's own message. The URI
 * itself is never printed, and `.env.local` is read only when MONGODB_URI is
 * not already in the environment.
 *
 * The same report is available on a live deployment, without a session:
 *   GET /api/health/db?token=<CRON_SECRET>
 */
import { existsSync, readFileSync } from "node:fs"
import { getMongoClient, closeMongoClient } from "@/lib/db/mongodb"
import { assertTransactionSupport } from "@/lib/db/transaction-readiness"
import { classifyDatabaseError } from "@/lib/api/upstream-error"
import { DATABASE_FAILURE_HINTS, describeMongoTarget, describeValueShape } from "@/lib/db/diagnostics"

function readDotEnv(key: string): string | undefined {
  for (const file of [".env.local", ".env"]) {
    if (!existsSync(file)) continue
    for (const line of readFileSync(file, "utf8").split("\n")) {
      const match = /^\s*([A-Za-z0-9_]+)\s*=\s*(.*)$/.exec(line)
      if (match?.[1] === key) return match[2].trim().replace(/^["']|["']$/g, "")
    }
  }
  return undefined
}

function reportFailure(error: unknown): void {
  const reason = classifyDatabaseError(error) ?? "unknown"
  console.error(`\nFAILED (${reason})`)
  if (error instanceof Error) {
    console.error(`  ${error.name}: ${error.message}`)
    const code = (error as { code?: unknown }).code
    if (code !== undefined) console.error(`  code: ${String(code)}`)
  } else {
    console.error(`  ${String(error)}`)
  }
  console.error(`  ${DATABASE_FAILURE_HINTS[reason]}`)
  process.exitCode = 1
}

async function main(): Promise<void> {
  const uri = process.env.MONGODB_URI ?? readDotEnv("MONGODB_URI")
  if (!uri) {
    console.error("MONGODB_URI is not set. Export it or put it in .env.local.")
    process.exitCode = 1
    return
  }

  const shape = describeValueShape(uri)
  if (shape.hasSurroundingWhitespace || shape.wrappedInQuotes) {
    console.warn("Warning: MONGODB_URI has surrounding whitespace or quotes. Remove them.")
  }

  const target = describeMongoTarget(uri)
  if (!target) {
    console.log("Target: <unparseable value>")
  } else {
    console.log(`Target: ${target.scheme}://${target.host}/${target.database || "(no database path)"}`)
    console.log(
      `  credentials: ${target.hasCredentials ? "present" : "MISSING"} · authSource: ${target.authSource ?? "(default)"}`,
    )
    if (!target.database) console.warn('  Warning: no database path, so the driver would use "test".')
  }

  const startedAt = Date.now()
  let client
  try {
    client = await getMongoClient()
  } catch (error) {
    reportFailure(error)
    return
  }
  console.log(`Connected in ${Date.now() - startedAt} ms.`)

  try {
    await assertTransactionSupport(client)
  } catch (error) {
    console.error("\nConnected, but the transaction readiness check failed.")
    console.error("  Atai needs a replica set or a sharded cluster; a standalone node cannot run its transactions.")
    if (error instanceof Error) console.error(`  ${error.message}`)
    process.exitCode = 1
    return
  }

  console.log("Transactions: supported.")
  console.log("OK — the connection string works.")
}

main()
  .catch((error) => {
    console.error("DATABASE CHECK FAILED:", error)
    process.exitCode = 1
  })
  .finally(async () => {
    await closeMongoClient()
  })
