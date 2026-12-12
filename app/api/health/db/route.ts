import { createHash, timingSafeEqual } from "node:crypto"
import { NextResponse } from "next/server"
import { MongoClient } from "mongodb"
import { classifyDatabaseError } from "@/lib/api/upstream-error"
import {
  DATABASE_FAILURE_HINTS,
  describeMongoTarget,
  describeValueShape,
  redactConnectionText,
} from "@/lib/db/diagnostics"

export const dynamic = "force-dynamic"

const PROBE_COLLECTIONS = ["users", "projects", "blog_articles"]
const TIMEOUT_MS = 8_000

/**
 * Operator-only database diagnostic.
 *
 *   GET /api/health/db?token=<CRON_SECRET>
 *   curl -H "Authorization: Bearer $CRON_SECRET" https://atai.ink/api/health/db
 *
 * Answers the questions a 503 cannot: is MONGODB_URI set, does it point at the
 * right cluster and database, does the login succeed, is it a replica set, and
 * can it actually read the collections. It never returns or logs the
 * connection string — the password is a credential and this endpoint is
 * reachable from a browser.
 *
 * It deliberately does not authenticate with a session: it has to work while
 * the database is down, so it cannot depend on the database. The gate is the
 * same shared secret the cron routes use.
 */
function secretMatches(candidate: string | null): boolean {
  const secret = process.env.CRON_SECRET
  if (!secret || !candidate) return false
  // Constant-time compare on fixed-length digests.
  return timingSafeEqual(
    createHash("sha256").update(candidate).digest(),
    createHash("sha256").update(secret).digest(),
  )
}

function candidateTokens(req: Request): string[] {
  const tokens: string[] = []
  const header = req.headers.get("authorization")
  if (header?.startsWith("Bearer ")) tokens.push(header.slice("Bearer ".length).trim())
  const token = new URL(req.url).searchParams.get("token")
  if (token) {
    tokens.push(token)
    // `URLSearchParams` decodes a literal `+` in a query string to a space, so a
    // base64 secret pasted into the browser would never match. Accept both forms.
    if (token.includes(" ")) tokens.push(token.replace(/ /g, "+"))
  }
  return tokens
}

function targetFindings(target: ReturnType<typeof describeMongoTarget>): {
  warnings: string[]
  notes: string[]
} {
  if (!target) return { warnings: ["The value is not a MongoDB URI."], notes: [] }
  const warnings: string[] = []
  const notes: string[] = []
  if (!target.hasCredentials) warnings.push("The URI carries no username/password.")
  if (!target.database) {
    // "test" is the driver's fallback, so an empty path is only wrong when the
    // collections live somewhere else — a note, not an alarm.
    notes.push(
      'No database path: the driver will use the "test" database. If your collections live in another database, add /<name>?authSource=admin.',
    )
  }
  if (!target.authSource) {
    if (target.database) {
      // Adding a path without authSource is worse than adding none: the driver
      // authenticates against that database, and an Atlas user lives in admin.
      warnings.push(
        `No authSource, so the driver would authenticate against "${target.database}". Atlas users live in admin — add authSource=admin.`,
      )
    } else {
      notes.push("No authSource; with no database path it defaults to admin, which is what Atlas uses.")
    }
  }
  return { warnings, notes }
}

export async function GET(req: Request) {
  // A missing secret answers 404 rather than 403 so an unconfigured deployment
  // does not advertise the surface.
  if (!candidateTokens(req).some(secretMatches)) {
    return NextResponse.json({ ok: false, error: { code: "NOT_FOUND", message: "Not found." } }, { status: 404 })
  }

  const uri = process.env.MONGODB_URI
  const report: Record<string, unknown> = {
    ok: false,
    environment: process.env.VERCEL_ENV ?? process.env.NODE_ENV ?? "unknown",
    region: process.env.VERCEL_REGION ?? null,
    configured: Boolean(uri),
    checkedAt: new Date().toISOString(),
  }

  if (!uri) {
    report.reason = "config"
    report.hint = "MONGODB_URI is not set on this deployment. Add it, then redeploy."
    return NextResponse.json(report)
  }

  const target = describeMongoTarget(uri)
  const findings = targetFindings(target)
  report.target = target
  report.warnings = findings.warnings
  report.notes = findings.notes
  report.valueShape = describeValueShape(uri)

  const startedAt = Date.now()
  let client: MongoClient | undefined
  try {
    // A dedicated client with a short timeout: the app's singleton is poisoned
    // by a rejected connection and would make this probe wait for it.
    client = new MongoClient(uri, {
      serverSelectionTimeoutMS: TIMEOUT_MS,
      connectTimeoutMS: TIMEOUT_MS,
      maxPoolSize: 2,
    })
    await client.connect()

    const db = client.db()
    const pingStartedAt = Date.now()
    await db.command({ ping: 1 })
    const pingMs = Date.now() - pingStartedAt

    const hello = await db.admin().command({ hello: 1 })
    const replicaSet = typeof hello.setName === "string" ? hello.setName : null
    const sharded = hello.msg === "isdbgrid"
    const logicalSessionTimeoutMinutes =
      typeof hello.logicalSessionTimeoutMinutes === "number" ? hello.logicalSessionTimeoutMinutes : null
    const maxWireVersion = typeof hello.maxWireVersion === "number" ? hello.maxWireVersion : null

    const collections: Record<string, number> = {}
    for (const name of PROBE_COLLECTIONS) {
      collections[name] = await db.collection(name).countDocuments()
    }

    report.ok = true
    report.connected = true
    report.latencyMs = Date.now() - startedAt
    report.pingMs = pingMs
    report.database = db.databaseName
    report.server = { replicaSet, sharded, logicalSessionTimeoutMinutes, maxWireVersion }
    // The same rule assertTransactionSupport() applies before the app will use
    // the client: Atai's writes need a replica set or a sharded cluster.
    report.transactionsReady =
      (sharded || Boolean(replicaSet)) &&
      (logicalSessionTimeoutMinutes ?? 0) > 0 &&
      (maxWireVersion ?? 0) >= (sharded ? 8 : 7)
    report.collections = collections
  } catch (error) {
    const reason = classifyDatabaseError(error) ?? "unknown"
    report.connected = false
    report.latencyMs = Date.now() - startedAt
    report.reason = reason
    report.hint = DATABASE_FAILURE_HINTS[reason]
    report.error = {
      name: error instanceof Error ? error.name : typeof error,
      code: (error as { code?: unknown } | null)?.code ?? null,
      // The driver message names the host and the auth mechanism; a credential
      // is redacted in case a URI ever leaks into it.
      message: redactConnectionText(error instanceof Error ? error.message : String(error)),
    }
  } finally {
    await client?.close().catch(() => {})
  }

  return NextResponse.json(report)
}
