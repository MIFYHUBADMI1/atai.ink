import { cookies, headers } from "next/headers"
import { ObjectId, type ClientSession } from "mongodb"
import { sessionsCol } from "@/lib/db/collections"
import { generateToken, hashToken } from "@/lib/auth/crypto"
import { findUserById, type UserDoc } from "@/lib/auth/users"
import { getMaxActiveSessionsForUser, DEFAULT_USER_MAX_ACTIVE_SESSIONS } from "@/lib/auth/session-policy"
import { SESSION_COOKIE_NAME, sessionCookieHeaders } from "@/lib/auth/session-cookie"
import { clearDemoCookieHeader } from "@/lib/demo/cookies"
import type { SessionDoc } from "@/lib/types/db"
import { AppError } from "@/lib/errors"
import { assertEmailVerified } from "@/lib/auth/verification-policy"
import { userNeedsOnboardingPlan } from "@/lib/onboarding/access"

/**
 * Real, database-backed sessions (spec section 6). A random opaque token is
 * set in an httpOnly cookie; only its SHA-256 hash is stored server-side, so
 * a DB read alone can never be replayed as a valid session. Sessions expire
 * server-side (TTL index) and can be revoked individually (logout) or in
 * bulk (logout-all-devices, account deletion).
 */
const COOKIE = SESSION_COOKIE_NAME
const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 30 // 30 days
/** Default live sessions per account, kept as the historical named constant.
 * The real caps are admin-configurable — see lib/auth/session-policy. */
export const MAX_ACTIVE_SESSIONS = DEFAULT_USER_MAX_ACTIVE_SESSIONS
/** How often a live session's lastSeenAt is refreshed — bounds session writes
 * while still giving Security settings a truthful "last active" signal. */
const SESSION_LAST_SEEN_INTERVAL_MS = 5 * 60 * 1000

/**
 * Cookie scope. A cookie's `Domain` must be a suffix of the host the browser
 * is actually talking to (RFC 6265 §5.2.3) — otherwise the browser silently
 * drops the `Set-Cookie` header and the user is left unauthenticated.
 * `NEXT_PUBLIC_APP_URL` is the CANONICAL production URL and is intentionally
 * left pointing at production while developing on localhost, so it can never
 * decide this: reading it alone made every local login emit
 * `Domain=.atai.ink` on a `localhost` response, which no browser stores.
 *
 * So the domain is derived from the REQUEST host, and the shared-parent-domain
 * behaviour is kept exactly where it is needed: a request that really arrived
 * on atai.ink / *.atai.ink (the developer portal is a rewrite inside this same
 * app) gets `.atai.ink`; everything else stays host-only.
 */
async function requestHost(): Promise<string> {
  try {
    const h = await headers()
    // `x-forwarded-host` may carry a comma list (proxy chain); the first entry
    // is the original client-facing host. Strip any port for host matching.
    const raw = h.get("x-forwarded-host") ?? h.get("host") ?? ""
    return raw.split(",")[0]?.trim().replace(/:\d+$/, "") ?? ""
  } catch {
    // Outside a request context (script/job): no host ⇒ host-only cookie.
    return ""
  }
}

function isApexOrSub(host: string, apex: string): boolean {
  return host === apex || host.endsWith(`.${apex}`)
}

async function sessionCookieDomain(): Promise<string | undefined> {
  const host = await requestHost()
  if (!host) return undefined
  return isApexOrSub(host, "atai.ink") ? ".atai.ink" : undefined
}

/** Local origins where `Secure` would only break the flow (plain http dev). */
function isLocalHost(host: string): boolean {
  return host === "localhost" || host === "127.0.0.1" || host === "0.0.0.0" || host === "::1" || host === "[::1]"
}

/**
 * `Secure` must describe the connection the browser actually used, not the
 * canonical URL. Precedence: the proxy's `x-forwarded-proto` when present
 * (Vercel always sets it) → a loopback request is insecure by definition →
 * otherwise fall back to the canonical HTTPS posture, so an origin we cannot
 * observe never gets a DOWNGRADED cookie.
 */
async function isSecureOrigin(): Promise<boolean> {
  const canonicalHttps = (process.env.NEXT_PUBLIC_APP_URL || "").startsWith("https://")
  let proto: string | null = null
  try {
    const h = await headers()
    proto = (h.get("x-forwarded-proto") ?? "").split(",")[0]?.trim().toLowerCase() || null
  } catch {
    proto = null
  }
  if (proto === "https") return true
  if (proto === "http") return false
  const host = await requestHost()
  if (host && isLocalHost(host)) return false
  return canonicalHttps || process.env.NODE_ENV === "production"
}

export async function createSession(userId: string): Promise<string> {
  const col = await sessionsCol()
  const token = generateToken()
  const tokenHash = hashToken(token)
  const now = Date.now()
  let userAgent: string | undefined
  try {
    const h = await headers()
    userAgent = h.get("user-agent") ?? undefined
  } catch {
    userAgent = undefined
  }
  await col.insertOne({
    _id: new ObjectId(),
    userId,
    tokenHash,
    userAgent,
    createdAt: now,
    lastSeenAt: now,
    expiresAt: new Date(now + SESSION_TTL_MS),
  })

  // Safety net for the per-account cap: keep the newest resolved cap of
  // live sessions. Normal sign-ins go through session-verification first
  // when the cap is already reached, so this only fires for paths that
  // bypass that check. `null` cap = unlimited (admin default) — no eviction.
  const capUser = await findUserById(userId)
  const cap = await getMaxActiveSessionsForUser({ isAdmin: !!capUser?.isAdmin })
  if (cap !== null) await evictOldestSessions(userId, cap)

  return token
}

/** Live (non-expired) session count for an account. */
export async function countActiveSessions(userId: string): Promise<number> {
  const col = await sessionsCol()
  return col.countDocuments({ userId, expiresAt: { $gt: new Date() } })
}

/** True when a new sign-in would push the account past its configured cap.
 * A `null` cap (admins by default) is unlimited — never reached. */
export async function sessionLimitReached(user: Pick<UserDoc, "id" | "isAdmin">): Promise<boolean> {
  const cap = await getMaxActiveSessionsForUser({ isAdmin: !!user.isAdmin })
  if (cap === null) return false
  return (await countActiveSessions(user.id)) >= cap
}

/** Delete the oldest live sessions until at most `keep` remain. Ties on
 * createdAt break by _id so ordering is deterministic; expired rows are left
 * for the TTL index. Returns the number of sessions revoked. */
export async function evictOldestSessions(userId: string, keep: number): Promise<number> {
  const col = await sessionsCol()
  const excess = await col
    .find({ userId, expiresAt: { $gt: new Date() } })
    .sort({ createdAt: -1, _id: -1 })
    .skip(keep)
    .project({ _id: 1 })
    .toArray()
  if (excess.length === 0) return 0
  const result = await col.deleteMany({ _id: { $in: excess.map((s) => s._id) } })
  return result.deletedCount ?? 0
}

/** The host/transport scope a browser cookie must use for this request. Shared
 * with the demo marker so both cookies live and die together. */
export async function sessionCookieScope(): Promise<{ domain?: string; secure: boolean }> {
  return { domain: await sessionCookieDomain(), secure: await isSecureOrigin() }
}

/**
 * Replace both possible shapes of the session cookie.
 *
 * A host-only cookie and a `.atai.ink` cookie are different cookies even when
 * they share a name. Next's `cookies()` jar is keyed by name, so it cannot
 * emit both deletions; this function returns raw `Set-Cookie` headers instead.
 */
export async function setSessionCookie(token: string): Promise<string[]> {
  const scope = await sessionCookieScope()
  return [
    ...sessionCookieHeaders({
      token,
      domain: scope.domain,
      maxAgeSeconds: SESSION_TTL_MS / 1000,
      secure: scope.secure,
    }),
    // A real sign-in must never inherit a demo marker from a previous visit.
    clearDemoCookieHeader(scope),
  ]
}

export async function clearSessionCookie(): Promise<string[]> {
  const scope = await sessionCookieScope()
  return [
    ...sessionCookieHeaders({
      domain: scope.domain,
      maxAgeSeconds: 0,
      secure: scope.secure,
    }),
    clearDemoCookieHeader(scope),
  ]
}

/**
 * Read every session token the browser actually sent.
 *
 * `RequestCookies` deduplicates by name, so `getAll(COOKIE)` can never expose
 * a legacy host-only cookie beside a domain cookie. Parse the raw Cookie
 * header first; the jar is only a fallback for request contexts without one.
 */
async function getSessionTokens(): Promise<string[]> {
  try {
    const raw = (await headers()).get("cookie")
    if (raw) {
      const tokens: string[] = []
      for (const part of raw.split(";")) {
        const separator = part.indexOf("=")
        if (separator < 0) continue
        if (part.slice(0, separator).trim() !== COOKIE) continue
        const value = part.slice(separator + 1).trim().replace(/^"|"$/g, "")
        if (!value) continue
        try {
          tokens.push(decodeURIComponent(value))
        } catch {
          tokens.push(value)
        }
      }
      if (tokens.length > 0) return Array.from(new Set(tokens))
    }
  } catch {
    /* Fall through to the request cookie jar. */
  }

  const jar = await cookies()
  const all = typeof jar.getAll === "function" ? jar.getAll(COOKIE) : []
  const tokens = all.map((cookie) => cookie.value).filter(Boolean)
  if (tokens.length > 0) return Array.from(new Set(tokens))
  const single = jar.get(COOKIE)?.value
  return single ? [single] : []
}

interface CurrentPrincipal {
  user: UserDoc
  session: SessionDoc
  tokenHash: string
}

async function resolveCurrentPrincipal(): Promise<CurrentPrincipal | null> {
  const tokens = await getSessionTokens()
  if (tokens.length === 0) return null

  // Authoritative reads enforce revocations and account restrictions across instances.
  const col = await sessionsCol()
  const principals: CurrentPrincipal[] = []
  for (const token of tokens) {
    const tokenHash = hashToken(token)
    const session = await col.findOne({ tokenHash, expiresAt: { $gt: new Date() } })
    if (!session) continue
    const user = await findUserById(session.userId)
    if (!user || user.banned || user.suspended) continue
    principals.push({ user, session, tokenHash })
  }
  if (principals.length === 0) return null

  // Two live tokens for different accounts is the cookie-tossing case. Do not
  // guess which account the request belongs to; force a fresh sign-in instead.
  if (new Set(principals.map((principal) => principal.user.id)).size > 1) return null

  const principal = principals.sort((a, b) => {
    const aSeen = a.session.lastSeenAt ?? a.session.createdAt ?? 0
    const bSeen = b.session.lastSeenAt ?? b.session.createdAt ?? 0
    return bSeen - aSeen
  })[0]

  const now = Date.now()
  const lastSeen = typeof principal.session.lastSeenAt === "number" ? principal.session.lastSeenAt : 0
  if (now - lastSeen > SESSION_LAST_SEEN_INTERVAL_MS) {
    try {
      await col.updateOne({ _id: principal.session._id }, { $set: { lastSeenAt: now } })
      principal.session.lastSeenAt = now
    } catch {
      // Last-activity is advisory only; never fail an authenticated request.
    }
  }

  return principal
}

export async function getCurrentUser(): Promise<UserDoc | null> {
  return (await resolveCurrentPrincipal())?.user ?? null
}

export interface CurrentSessionContext {
  user: UserDoc
  sessionId: string
  tokenHash: string
  lastSeenAt?: number
}

/** Like requireUser, but also returns the server-side session identity so
 * routes can perform "all sessions except this one" operations safely. */
export async function requireUserWithSession(): Promise<CurrentSessionContext> {
  const principal = await resolveCurrentPrincipal()
  if (!principal) throw new AppError("UNAUTHORIZED")
  return {
    user: principal.user,
    sessionId: principal.session._id.toString(),
    tokenHash: principal.tokenHash,
    lastSeenAt: principal.session.lastSeenAt,
  }
}

/** Returns the current user id, throwing-free — used by routes that must
 * reject unauthenticated callers. Prefer `requireUser` in API routes. */
export async function getUserId(): Promise<string | null> {
  const user = await getCurrentUser()
  return user?.id ?? null
}

export interface RequireUserOptions {
  /** Only the handful of routes that must work before verification
   * (session bootstrap, resend, change-email/password, account deletion). */
  allowUnverified?: boolean
  /** Bootstrap, billing and account routes that must work before the founder
   * has chosen an onboarding plan (session bootstrap, theme, checkout, top-up,
   * profile/security). Everything else is locked until a plan exists. */
  allowPlanless?: boolean
}

/** Resolve the current user or throw a typed 401 — the standard guard for
 * any API route that requires authentication. Ban/suspension is enforced
 * here, not only at login: a session created before a ban must die with it.
 * Verified email is required by default; internal functionality is locked
 * for unverified accounts. */
export async function requireUser(options: RequireUserOptions = {}): Promise<UserDoc> {
  const user = await getCurrentUser()
  if (!user) throw new AppError("UNAUTHORIZED")
  if (user.banned || user.suspended) throw new AppError("UNAUTHORIZED")
  if (!options.allowUnverified) assertEmailVerified(user)
  if (!options.allowPlanless && (await userNeedsOnboardingPlan(user))) {
    throw new AppError("PLAN_REQUIRED")
  }
  return user
}

/** Resolve the current user as an admin or throw 403. */
export async function requireAdmin(): Promise<UserDoc> {
  const user = await requireUser()
  if (!user.isAdmin) throw new AppError("UNAUTHORIZED", "Admin access required.", 403)
  return user
}

export async function destroyCurrentSession(): Promise<string[]> {
  const tokens = await getSessionTokens()
  if (tokens.length > 0) {
    const col = await sessionsCol()
    // If a legacy host-only cookie survived beside the domain cookie, the
    // browser sent both. Logout must revoke every one it sent, not just the
    // first one `cookies().get()` happened to return.
    await col.deleteMany({ tokenHash: { $in: tokens.map(hashToken) } })
  }
  return clearSessionCookie()
}

/** Revoke every active session for a user — used on password change and
 * account deletion (spec section 6). */
export async function destroyAllSessionsForUser(userId: string, session?: ClientSession): Promise<void> {
  const col = await sessionsCol()
  await col.deleteMany({ userId }, { session })
}
