import { postJson } from "@/lib/client/api"
import { useClientStore } from "@/lib/store/client-store"
import { safeNextPath } from "@/lib/auth/safe-next"

export const PENDING_START_KEY = "atai:pending-start"
export const REFERRAL_KEY = "referral_code"

export type AuthView = "login" | "signup" | "forgot" | "forgot-sent" | "session-verify"

export type PendingStart = {
  prompt: string
  /** User-confirmed project title; required before a project is created. */
  title?: string
  href: string 
  source?: string
  signalType?: "url" | "idea"
  mode?: "idea" | "website" | "url" | "github"
  pipelineMode?: "legacy" | "heavy"
  idempotencyKey?: string
  /** Source link captured at submit time (website URL or GitHub repo) when the
   * composer ran in a link mode. The prompt is often composed multi-paragraph
   * prose, so extracting from it after the fact is unreliable — this field is
   * what guarantees the created project carries a sourceUrl and gets crawled. */
  url?: string
  /** Files the founder attached in the composer (data URIs). Shared with the
   * build pipeline with the first build. */
  files?: Array<{ name: string; content: string; size?: number }>
}

export function sanitizeNext(value?: string | null, fallback = "/dashboard"): string {
  return safeNextPath(value, fallback)
}

function readSessionValue(key: string): string | null {
  try {
    return sessionStorage.getItem(key)
  } catch {
    return null
  }
}

function writeSessionValue(key: string, value: string | null): void {
  try {
    if (value === null) sessionStorage.removeItem(key)
    else sessionStorage.setItem(key, value)
  } catch {
    /* Storage can be disabled; the in-memory store still works. */
  }
}

function withIdempotency(data: PendingStart): PendingStart {
  if (data.idempotencyKey) return data
  const key =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2)}`
  return { ...data, idempotencyKey: key }
}

export function savePendingStart(data: PendingStart) {
  if (typeof window === "undefined") return
  const next = withIdempotency({ ...data, href: sanitizeNext(data.href, "/start") })
  writeSessionValue(PENDING_START_KEY, JSON.stringify(next))
  void persistPendingStart(next)
}

export async function persistPendingStart(data?: PendingStart | null) {
  if (typeof window === "undefined") return
  const pending = data ?? peekPendingStart()
  if (!pending?.prompt) return
  try {
    await fetch("/api/start/pending", {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json" },
      credentials: "include",
      body: JSON.stringify(pending),
    })
  } catch {
    /* cookie/sessionStorage still hold a local copy */
  }
}

export async function restorePendingStart(): Promise<PendingStart | null> {
  const local = peekPendingStart()
  if (local) return local
  try {
    const res = await fetch("/api/start/pending", { headers: { accept: "application/json" }, credentials: "include" })
    const body = (await res.json().catch(() => null)) as { ok?: boolean; data?: { pending?: PendingStart | null } } | null
    const pending = body?.ok ? body.data?.pending ?? null : null
    if (pending?.prompt) {
      const safe = { ...pending, href: sanitizeNext(pending.href, "/start") }
      writeSessionValue(PENDING_START_KEY, JSON.stringify(safe))
      return safe
    }
  } catch {
    /* fall through */
  }
  return null
}

export function peekPendingStart(): PendingStart | null {
  if (typeof window === "undefined") return null
  try {
    const raw = readSessionValue(PENDING_START_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as PendingStart
    if (!parsed?.prompt || !parsed?.href) return null
    return { ...parsed, href: sanitizeNext(parsed.href, "/start") }
  } catch {
    return null
  }
}

export function takePendingStart(): PendingStart | null {
  const pending = peekPendingStart()
  if (typeof window !== "undefined") writeSessionValue(PENDING_START_KEY, null)
  if (typeof window !== "undefined") {
    void fetch("/api/start/pending", { method: "DELETE", credentials: "include" }).catch(() => undefined)
  }
  return pending
}

export function persistReferralCode(code?: string | null) {
  if (typeof window === "undefined") return
  const value = code?.trim()
  if (value) writeSessionValue(REFERRAL_KEY, value)
}

export function getReferralCode(): string | undefined {
  if (typeof window === "undefined") return undefined
  return readSessionValue(REFERRAL_KEY) || undefined
}

export function clearReferralCode() {
  if (typeof window === "undefined") return
  writeSessionValue(REFERRAL_KEY, null)
}

export function buildOAuthHref(
  provider: "google" | "github",
  options?: { next?: string | null; ref?: string | null },
): string {
  const params = new URLSearchParams()
  const next = options?.next ? sanitizeNext(options.next, "") : ""
  if (next) params.set("next", next)
  const ref = options?.ref?.trim()
  if (ref) params.set("ref", ref)
  const qs = params.toString()
  return `/api/auth/${provider}${qs ? `?${qs}` : ""}`
}

export function humanizeAuthError(error: unknown): string {
  if (error instanceof Error && error.message) {
    const message = error.message.trim()
    if (/supabase|firebase|authapierror|mongodb|internal server|stack/i.test(message)) {
      return "Something went wrong. Please try again."
    }
    return message
  }
  return "Something went wrong. Please try again."
}

export async function refreshSessionAfterAuth() {
  // The cookie now belongs to the new account. Wipe the old session and every
  // user-scoped slice first: returning early because an old session object was
  // still in memory is how the previous account's data survived a sign-in.
  useClientStore.getState().clearAll()
  // A slow /api/me (dev compiles, cold DB) must not strand a successful
  // sign-in on the auth screen. Retry briefly before giving up.
  for (let attempt = 0; attempt < 4; attempt++) {
    await useClientStore.getState().fetchSession()
    if (useClientStore.getState().session?.user) return
    await new Promise((resolve) => setTimeout(resolve, 1000 * (attempt + 1)))
  }
  throw new Error("We signed you in, but couldn't load your session. Please try again.")
}

export interface LoginResult {
  sessionVerificationRequired?: boolean
  verificationId?: string
  email?: string
}

export async function loginWithPassword(email: string, password: string): Promise<LoginResult | undefined> {
  const data = await postJson<LoginResult>("/api/auth/login", { email, password })
  // Session-cap sign-ins pause for an emailed code instead of creating a
  // session — the caller switches to the code-entry view.
  if (data?.sessionVerificationRequired) return data
  await refreshSessionAfterAuth()
  return data
}

/** Redeem the emailed sign-in code: evicts the oldest sessions server-side
 * and creates the new session cookie. */
export async function verifySessionCode(code: string) {
  await postJson("/api/auth/session-verification", { action: "verify", code })
  await refreshSessionAfterAuth()
}

export async function resendSessionVerificationCode(verificationId: string, email?: string) {
  return postJson<{ sent?: boolean; reason?: string; retryAfterSeconds?: number; verificationId?: string }>(
    "/api/auth/session-verification",
    { action: "resend", id: verificationId, email },
  )
}

export interface RegisterResult {
  referralCaptured?: boolean
  referralBonus?: number
  referrerName?: string
}

export async function registerWithPassword(payload: {
  name: string
  email: string
  password: string
  ref?: string
}): Promise<RegisterResult> {
  const result = await postJson<RegisterResult>("/api/auth/register", payload)
  clearReferralCode()
  await refreshSessionAfterAuth()
  return result
}

export async function requestPasswordReset(email: string) {
  await postJson("/api/auth/forgot-password", { email })
}

export async function resendVerificationEmail() {
  return postJson<{ sent?: boolean; alreadyVerified?: boolean; reason?: string }>("/api/auth/resend-verification")
}
