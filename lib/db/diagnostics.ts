import type { DatabaseFailureReason } from "@/lib/api/upstream-error"

/**
 * Connection-string facts that are safe to show an operator.
 *
 * A MongoDB URI carries the database user's password, so it is never returned
 * or logged. The scheme, host, database, authSource and option *names* are
 * enough to spot the usual mistakes — wrong cluster, missing database path,
 * missing authSource — and the password can be compared by length instead.
 */
export interface MongoTargetDescription {
  scheme: string
  host: string
  database: string
  hasCredentials: boolean
  authSource: string | null
  options: string[]
}

export function describeMongoTarget(uri: string): MongoTargetDescription | null {
  const schemeEnd = uri.indexOf("://")
  if (schemeEnd < 0) return null
  const scheme = uri.slice(0, schemeEnd)
  const rest = uri.slice(schemeEnd + 3)
  // The last `@` separates credentials from the host, which also survives an
  // unencoded `@` inside the password.
  const at = rest.lastIndexOf("@")
  const afterAuth = at >= 0 ? rest.slice(at + 1) : rest
  const queryAt = afterAuth.indexOf("?")
  const beforeQuery = queryAt >= 0 ? afterAuth.slice(0, queryAt) : afterAuth
  const query = queryAt >= 0 ? afterAuth.slice(queryAt + 1) : ""
  const slash = beforeQuery.indexOf("/")
  const host = slash >= 0 ? beforeQuery.slice(0, slash) : beforeQuery
  if (!host) return null

  let database = slash >= 0 ? beforeQuery.slice(slash + 1) : ""
  try {
    database = decodeURIComponent(database)
  } catch {
    /* keep the raw path */
  }

  const params = new URLSearchParams(query)
  return {
    scheme,
    host,
    database,
    hasCredentials: at >= 0,
    authSource: params.get("authSource"),
    options: [...new Set(params.keys())].sort(),
  }
}

/** Shape checks that catch the mistakes a paste makes: a stray newline or a quoted value. */
export function describeValueShape(value: string): {
  length: number
  hasSurroundingWhitespace: boolean
  wrappedInQuotes: boolean
} {
  return {
    length: value.length,
    hasSurroundingWhitespace: value !== value.trim(),
    wrappedInQuotes: /^["']|["']$/.test(value),
  }
}

/** Remove anything that could carry a credential out of a driver message. */
export function redactConnectionText(text: string): string {
  return text
    .replace(/mongodb(\+srv)?:\/\/[^\s"'`]+/gi, "mongodb$1://<redacted>")
    .replace(/((?:password|pwd)=)[^&\s]+/gi, "$1<redacted>")
}

export const DATABASE_FAILURE_HINTS: Record<DatabaseFailureReason | "unknown", string> = {
  auth: "The cluster answered and rejected the login. Re-copy the connection string for the right database user, and URL-encode any @ : / ? # % in the password.",
  permission:
    "The login worked but the user has no rights on this database. Give it readWrite on the database named in the URI path (Atlas → Database Access).",
  config:
    "MONGODB_URI could not be parsed. Check for a missing mongodb+srv:// scheme, an unencoded special character, or quotes around the value.",
  dns: "The cluster hostname did not resolve. Check the host in the URI and that the cluster still exists.",
  network: "The host is unreachable. Check the Atlas IP access list and that the cluster is not paused.",
  timeout: "The connection pool timed out. Retry; if it persists the cluster is saturated.",
  tls: "TLS failed. Check the system clock, and that the URI does not force a bad ssl/tls option.",
  unavailable: "The driver reported a generic connection failure.",
  unknown: "The driver reported a failure that is not recognised — read the message above.",
}
