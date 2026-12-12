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
 */
import { existsSync, readFileSync } from "node:fs"
import { getMongoClient, closeMongoClient } from "@/lib/db/mongodb"
import { assertTransactionSupport } from "@/lib/db/transaction-readiness"
import { classifyDatabaseError, type DatabaseFailureReason } from "@/lib/api/upstream-error"

const HINTS: Record<DatabaseFailureReason | "unknown", string> = {
  auth: "The cluster answered and rejected the login. Re-copy the connection string for the right database user, and URL-encode any @ : / ? # % in the password.",
  permission:
    "The login worked but the user has no rights on this database. Give it readWrite on the database named in the URI path (Atlas → Database Access).",
  config:
    "MONGODB_URI could not be parsed. Check for a missing mongodb+srv:// scheme, an unencoded special character, or quotes around the value.",
  dns: "The cluster hostname did not resolve. Check the host in the URI and that the cluster still exists.",
  network:
    "The host is unreachable. Check the Atlas IP access list and that the cluster is not paused.",
  timeout: "The connection pool timed out. Retry; if it persists the cluster is saturated.",
  tls: "TLS failed. Check the system clock, and that the URI does not force a bad ssl/tls option.",
  unavailable: "The driver reported a generic connection failure.",
  unknown: "The driver reported a failure this script does not recognise — read the message above.",
}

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

/** Scheme, credentials placeholder and database path only — never the password. */
function describeUri(uri: string): string {
  const split = uri.indexOf("://")
  if (split < 0) return "<unparseable value>"
  const scheme = uri.slice(0, split + 3)
  const rest = uri.slice(split + 3)
  const at = rest.lastIndexOf("@")
  const target = (at >= 0 ? rest.slice(at + 1) : rest).split("?")[0]
  return `${scheme}${at >= 0 ? "<credentials>@" : ""}${target}`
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
  console.error(`  ${HINTS[reason]}`)
  process.exitCode = 1
}

async function main(): Promise<void> {
  const uri = process.env.MONGODB_URI ?? readDotEnv("MONGODB_URI")
  if (!uri) {
    console.error("MONGODB_URI is not set. Export it or put it in .env.local.")
    process.exitCode = 1
    return
  }
  if (uri !== uri.trim() || /^["']/.test(uri)) {
    console.warn("Warning: MONGODB_URI has surrounding whitespace or quotes. Remove them.")
  }

  console.log(`MONGODB_URI: ${describeUri(uri)}`)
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
