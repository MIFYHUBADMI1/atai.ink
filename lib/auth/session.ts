import { cookies, headers } from "next/headers"
import { ObjectId, type ClientSession } from "mongodb"
import { sessionsCol } from "@/lib/db/collections"
import { generateToken, hashToken } from "@/lib/auth/crypto"
import { findUserById, type UserDoc } from "@/lib/auth/users"
import { getMaxActiveSessionsForUser, DEFAULT_USER_MAX_ACTIVE_SESSIONS } from "@/lib/auth/session-policy"
import type { SessionDoc } from "@/lib/types/db"
import { AppError } from "@/lib/errors"
import { assertEmailVerified } from "@/lib/auth/verification-policy"

/**
 * Real, database-backed sessions (spec section 6). A random opaque token is
 * set in an httpOnly cookie; only its SHA-256 hash is stored server-side, so
 * a DB read alone can never be replayed as a valid session. Sessions expire
 * server-side (TTL index) and can be revoked individually (logout) or in
 * bulk (logout-all-devices, account deletion).
 */
const COOKIE = "Atai_session"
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
  if (process.env.NODE_ENV === "production") return true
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
  return canonicalHttps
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

/**
 * Delete both possible shapes of the session cookie.
 *
 * A host-only cookie and a `.atai.ink` cookie are different cookies even when
 * they share a name. If a legacy host-only cookie survives next to the current
 * domain cookie, the browser sends both and `cookies().get()` may return the
 * old account's token — the session then appears to switch between accounts.
 * Always delete the host-only variant and the request's domain variant before
 * writing or clearing the session.
 */
async function deleteSessionCookieVariants(
  jar: Awaited<ReturnType<typeof cookies>>,
  domain: string | undefined,
): Promise<void> {
  jar.delete({ name: COOKIE, path: "/" })
  if (domain) jar.delete({ name: COOKIE, path: "/", domain })
}

export async function setSessionCookie(token: string): Promise<void> {
  const jar = await cookies()
  const domain = await sessionCookieDomain()
  await deleteSessionCookieVariants(jar, domain)
  jar.set(COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: await isSecureOrigin(),
    path: "/",
    domain,
    maxAge: SESSION_TTL_MS / 1000,
  })
}

export async function clearSessionCookie(): Promise<void> {
  const jar = await cookies()
  await deleteSessionCookieVariants(jar, await sessionCookieDomain())
}

async function getSessionTokens(): Promise<string[]> {
  const jar = await cookies()
  const all = typeof jar.getAll === "function" ? jar.getAll(COOKIE) : []
  const tokens = all.map((cookie) => cookie.value).filter(Boolean)
  if (tokens.length > 0) return tokens
  const single = jar.get(COOKIE)?.value
  return single ? [single] : []
}

async function getSessionToken(): Promise<string | null> {
  return (await getSessionTokens())[0] ?? null
}

interface CurrentPrincipal {
  user: UserDoc
  session: SessionDoc
  tokenHash: string
}

async function resolveCurrentPrincipal(): Promise<CurrentPrincipal | null> {
  const token = await getSessionToken()
  if (!token) return null
  const tokenHash = hashToken(token)

  // Authoritative reads enforce revocations and account restrictions across instances.
  const col = await sessionsCol()
  const session = await col.findOne({ tokenHash, expiresAt: { $gt: new Date() } })
  if (!session) return null
  const user = await findUserById(session.userId)
  if (!user || user.banned || user.suspended) return null

  const now = Date.now()
  const lastSeen = typeof session.lastSeenAt === "number" ? session.lastSeenAt : 0
  if (now - lastSeen > SESSION_LAST_SEEN_INTERVAL_MS) {
    try {
      await col.updateOne({ _id: session._id }, { $set: { lastSeenAt: now } })
      session.lastSeenAt = now
    } catch {
      // Last-activity is advisory only; never fail an authenticated request.
    }
  }

  return { user, session, tokenHash }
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
  return user
}

/** Resolve the current user as an admin or throw 403. */
export async function requireAdmin(): Promise<UserDoc> {
  const user = await requireUser()
  if (!user.isAdmin) throw new AppError("UNAUTHORIZED", "Admin access required.", 403)
  return user
}

export async function destroyCurrentSession(): Promise<void> {
  const tokens = await getSessionTokens()
  if (tokens.length > 0) {
    const col = await sessionsCol()
    // If a legacy host-only cookie survived beside the domain cookie, the
    // browser sent both. Logout must revoke every one it sent, not just the
    // first one `cookies().get()` happened to return.
    await col.deleteMany({ tokenHash: { $in: tokens.map(hashToken) } })
  }
  await clearSessionCookie()
}

/** Revoke every active session for a user — used on password change and
 * account deletion (spec section 6). */
export async function destroyAllSessionsForUser(userId: string, session?: ClientSession): Promise<void> {
  const col = await sessionsCol()
  await col.deleteMany({ userId }, { session })
}
