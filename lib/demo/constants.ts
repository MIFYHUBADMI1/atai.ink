/**
 * Demo accounts are real accounts with curated rows. The public demo is
 * read-only: an edge cookie marks the browser and every mutating API request
 * is refused before it can spend credits or change a business.
 *
 * Kept free of server-only imports so the edge proxy, the session writer and
 * client components can share one name.
 */

export const DEMO_COOKIE_NAME = "Atai_demo"
export const DEMO_COOKIE_MAX_AGE_SECONDS = 60 * 60 * 24 * 30
export const DEMO_SEED_VERSION = 1

export const DEMO_KINDS = ["public", "private"] as const
export type DemoKind = (typeof DEMO_KINDS)[number]

/** The public demo is the only read-only one. The private marketing account is
 * a normal interactive account created by an admin. */
export function isReadOnlyDemo(kind: DemoKind | undefined): boolean {
  return kind === "public"
}

export function demoCookieValue(kind: DemoKind): string {
  return kind
}

export function isReadOnlyDemoCookie(value: string | undefined | null): boolean {
  return value === "public"
}

const DEMO_MUTATION_ALLOWLIST = new Set([
  // A visitor must always be able to leave the demo.
  "/api/auth/logout",
  // Starting the demo is the request that creates the session and cookie.
  "/api/demo/start",
])

/**
 * True when a request from a public-demo browser must be refused.
 * Reads stay open; only state-changing API calls are blocked.
 */
export function demoWriteBlocked(input: {
  method: string
  pathname: string
  cookie: string | undefined | null
}): boolean {
  if (!isReadOnlyDemoCookie(input.cookie)) return false
  const method = input.method.toUpperCase()
  if (method === "GET" || method === "HEAD" || method === "OPTIONS") return false
  if (!input.pathname.startsWith("/api/")) return false
  return !DEMO_MUTATION_ALLOWLIST.has(input.pathname)
}
