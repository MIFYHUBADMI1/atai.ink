import { NextResponse } from "next/server"
import type { NextRequest } from "next/server"
import { DEMO_COOKIE_NAME, demoWriteBlocked, isReadOnlyDemoCookie } from "@/lib/demo/constants"

/**
 * Edge-level proxy (Next.js 16 — renamed from middleware.ts).
 *
 * Purpose: short-circuit API requests that have no session cookie at all,
 * before they reach any route handler. This eliminates the 2 MongoDB round-
 * trips (session lookup + user lookup) that every `requireUser` / `requireAdmin`
 * call would otherwise make for obviously unauthenticated requests — e.g.
 * a bot probing endpoints with no cookie.
 *
 * This is intentionally a shallow check (cookie PRESENCE only — not
 * validity). Full token hashing and DB validation still happen inside
 * `requireUser` / `requireAdmin`. Do NOT rely on this alone for auth.
 *
 * Excluded from the matcher:
 *  - Public auth routes (login, register, forgot-password, OAuth callback, etc.)
 *  - Billing webhook (signed with HMAC — has its own auth; no session cookie)
 *  - Static assets and Next.js internals
 *  - Domain verification files (`atai-verif*`), which are public proof by
 *    design: a session gate would redirect our own verifier to the login page
 *    and turn a correct file into a token mismatch.
 */

const SESSION_COOKIE = "Atai_session"

const REFERRAL_COOKIE = "Atai_referral"
/** Referral attribution outlives a single browsing session: a founder may
 * click a link, read the site, then sign up days later. */
const REFERRAL_COOKIE_MAX_AGE = 60 * 60 * 24 * 30

/** The referral code carried by `?ref=`, normalized for storage. */
export function referralCodeFrom(request: NextRequest): string | null {
  const raw = request.nextUrl.searchParams.get("ref")?.trim().toUpperCase()
  if (!raw) return null
  return /^[A-Z0-9][A-Z0-9-]{2,39}$/.test(raw) ? raw : null
}

/**
 * Keep the referral code across the whole signup journey — landing page,
 * register form, OAuth redirect, and callback. sessionStorage alone lost it
 * whenever the client rendered the OAuth button before reading `?ref=`, which
 * is why Google and GitHub signups arrived unattributed. First touch wins so a
 * later link cannot steal attribution from the one a founder actually used.
 */
/**
 * Authenticated API responses are per-account. Mark them private and
 * uncacheable here as a floor: a route that forgets `Cache-Control` must not
 * let a browser or shared proxy serve Account A's JSON to Account B.
 */
function privateApi(response: NextResponse): NextResponse {
  response.headers.set("Cache-Control", "private, no-store")
  response.headers.set("Vary", "Cookie")
  return response
}

function withReferral(request: NextRequest, response: NextResponse): NextResponse {
  const code = referralCodeFrom(request)
  if (!code || request.cookies.get(REFERRAL_COOKIE)?.value) return response
  response.cookies.set(REFERRAL_COOKIE, code, {
    httpOnly: true,
    sameSite: "lax",
    secure: request.nextUrl.protocol === "https:",
    path: "/",
    maxAge: REFERRAL_COOKIE_MAX_AGE,
  })
  return response
}

/**
 * Developer portal host rewrite — OPT-IN only. The portal's one public location
 * is /developers on the canonical app origin, so production needs no subdomain
 * and never invents one. `NEXT_PUBLIC_DEV_PORTAL_HOST` exists only to point a
 * separate staging host into the same /developers subtree.
 */
export function developerPortalHost(): string {
  return process.env.NEXT_PUBLIC_DEV_PORTAL_HOST?.toLowerCase() ?? ""
}

function isDeveloperHost(hostname: string): boolean {
  const portal = developerPortalHost()
  return portal !== "" && (hostname === portal || hostname.endsWith(`.${portal}`))
}

/** A demo visitor may browse the product's own pages, but never a workspace. */
export function isWorkspacePath(pathname: string): boolean {
  return (
    pathname === "/project" ||
    pathname.startsWith("/project/") ||
    pathname === "/business" ||
    pathname.startsWith("/business/")
  )
}

/** Workspaces and the create-a-workspace flow both need a real account. */
export function isDemoBlockedPath(pathname: string): boolean {
  return (
    isWorkspacePath(pathname) ||
    pathname === "/new" ||
    pathname.startsWith("/new/") ||
    pathname === "/start"
  )
}
// API routes that are intentionally public (no session required).
// Exported for the edge-gate regression tests (proxy.test.ts).
export const PUBLIC_API_PREFIXES = [
  "/api/auth/login",
  "/api/auth/register",
  "/api/auth/forgot-password",
  "/api/auth/reset-password",
  "/api/auth/verify-email",
  "/api/auth/confirm-email-change",
  "/api/auth/session-verification",
  "/api/auth/github",
  "/api/auth/google",
  "/api/demo/start",
  "/api/billing/webhook",
  "/api/webhooks/bundle-social",
  "/api/internal/", // Internal server-to-server APIs (authenticated via x-internal-key header)
  // Intentionally-anonymous surfaces: the handlers are built for logged-out
  // visitors (getCurrentUser().catch(() => null), pricing shown on public
  // pages, uptime probes). Without these entries the cookie-presence gate
  // below 401'd every anonymous visitor — e.g. /explore rendered an empty
  // grid with a "Failed to load projects" toast for logged-out users.
  "/api/public/",
  // Atai Runtime invocation API (Phase 4): a SEPARATE authentication domain —
  // customer ATAI_API_KEY via `Authorization: Bearer ...`, never session
  // cookies. Authentication happens inside the route handler via
  // authenticateRuntimeRequest() (lib/runtime/auth). Management routes under
  // /api/runtime/keys/* intentionally stay OUT of this list (session-gated).
  //
  // NOTE: the exact path "/api/runtime/v1" (no trailing slash) is matched
  // separately below — a startsWith("/api/runtime/v1/") prefix alone misses
  // it, which sent every SDK request to the session gate for a 401 before
  // Bearer authentication ever ran (Phase 7 audit CRITICAL finding).
  "/api/runtime/v1/",
  // Public analytics collector: the snippet installed in an app Atai does not
  // host posts here from a visitor's browser, authenticated by a PUBLISHABLE
  // key (analytics-only scope), never by a session cookie. It must answer a
  // logged-out visitor on a stranger's domain, so the cookie gate cannot apply.
  "/api/analytics/collect",
  // Client error reporter: an error boundary can fire before (or without) a
  // session — a root-layout failure renders `global-error`. The route is
  // anonymous, rate-limited per IP and stores nothing personal, so the cookie
  // gate must not turn a report into a 401.
  "/api/client-errors",
]

export function proxy(request: NextRequest) {
  const { pathname, hostname } = request.nextUrl

  // Developer portal subdomain → rewrite PAGE paths into the /developers
  // route subtree. (Same app, same session; only the URL surface differs.)
  // /api/* and /_next/* are EXCLUDED: relative fetches from portal pages must
  // hit the real API routes (session-gated below), and static assets are
  // host-relative — rewriting either would break the portal.
  if (isDeveloperHost(hostname) && !pathname.startsWith("/api/") && !pathname.startsWith("/_next/")) {
    const target = pathname === "/" ? "/developers" : `/developers${pathname}`
    return withReferral(request, NextResponse.rewrite(new URL(target, request.url)))
  }

  // The public demo is a product tour, not a workspace. A project or business
  // workspace needs an account of its own, so a demo visitor is sent to the
  // unlock page before any workspace data is fetched.
  if (isReadOnlyDemoCookie(request.cookies.get(DEMO_COOKIE_NAME)?.value) && isDemoBlockedPath(pathname)) {
    const target = new URL("/demo/unlock", request.url)
    target.searchParams.set("next", `${pathname}${request.nextUrl.search}`)
    return withReferral(request, NextResponse.redirect(target))
  }

  // Only gate /api/* routes — page routes handle their own redirects client-side.
  if (!pathname.startsWith("/api/")) {
    return withReferral(request, NextResponse.next())
  }

  // Allow explicitly public API routes through without a session cookie.
  // The runtime invocation endpoint is matched EXACTLY (no trailing slash in
  // the SDK's URL construction); exact matching also avoids over-matching a
  // hypothetical future sibling like /api/runtime/v10. /api/health and
  // /api/credit-costs are exact for the same reason — /api/health/planning
  // must stay session-gated (admin diagnostics).
  if (
    pathname === "/api/runtime/v1" ||
    pathname === "/api/health" ||
    // Operator database diagnostic: gated by CRON_SECRET inside the route,
    // because it has to answer while no session can be established.
    pathname === "/api/health/db" ||
    // Starting the public demo creates the session that the cookie gate would
    // otherwise require, so it must be reachable while logged out.
    pathname === "/api/demo/start" ||
    pathname === "/api/credit-costs" ||
    pathname === "/api/explore" || pathname.startsWith("/api/explore/") ||
    PUBLIC_API_PREFIXES.some((prefix) => pathname.startsWith(prefix))
  ) {
    return withReferral(request, NextResponse.next())
  }

  // The public demo is a real account with curated data. Reads are open; a
  // write would spend its credits or change the shared rows, so it stops here
  // before any route handler can act on it.
  if (
    demoWriteBlocked({
      method: request.method,
      pathname,
      cookie: request.cookies.get(DEMO_COOKIE_NAME)?.value,
    })
  ) {
    return withReferral(
      request,
      privateApi(
        NextResponse.json(
          {
            ok: false,
            error: {
              code: "DEMO_READ_ONLY",
              message:
                "This is a read-only demo. Create your own Atai account to make changes, run builds or spend credits.",
            },
          },
          { status: 403 },
        ),
      ),
    )
  }

  // For all other /api/* routes: require the session cookie to be present.
  // If it's missing there's no point hitting the DB — return 401 immediately.
  const hasSession = request.cookies.has(SESSION_COOKIE)
  if (!hasSession) {
    return withReferral(
      request,
      privateApi(
        NextResponse.json(
          { ok: false, error: { code: "UNAUTHORIZED", message: "Please sign in to continue." } },
          { status: 401 },
        ),
      ),
    )
  }

  return withReferral(request, privateApi(NextResponse.next()))
}

export const config = {
  matcher: [
    // Run on all paths except Next.js internals, static files, and the public
    // domain-verification files (`atai-verify-*.txt`, legacy `atai-verification-*`).
    "/((?!_next/static|_next/image|favicon.ico|sitemap.xml|robots.txt|atai-verif).*)",
  ],
}
