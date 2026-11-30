import { NextResponse } from "next/server"
import { cookies } from "next/headers"
import { randomBytes } from "node:crypto"
import { buildGoogleAuthUrl } from "@/lib/auth/google"
import { handleRouteError } from "@/lib/api/respond"
import { safeNextPath } from "@/lib/auth/safe-next"
import { requestIsSecure } from "@/lib/auth/request-secure"

const REFERRAL_COOKIE = "Atai_referral"
const REFERRAL_CODE_RE = /^ATAI-[A-Z0-9](?:[A-Z0-9-]{1,28}[A-Z0-9])$/

const STATE_COOKIE = "Atai_oauth_state"

/** Redirects to Google's consent screen with a random CSRF `state`, stashed
 * in a short-lived cookie for the callback to verify (spec section 3). */
export async function GET(req: Request) {
  try {
    const requestUrl = new URL(req.url)
    const requestedNext = requestUrl.searchParams.get("next")
    const next = safeNextPath(requestedNext, "/workspace")
    const refCode = requestUrl.searchParams.get("ref")?.trim().toUpperCase()
    // `connect=1` marks an explicit "link Google to my signed-in account"
    // intent. The callback verifies the current session before linking — it
    // never creates a session or switches accounts in this mode.
    const connect = requestUrl.searchParams.get("connect") === "1"
    const secure = requestIsSecure(req)
    const state = randomBytes(16).toString("hex")
    const url = buildGoogleAuthUrl(state)
    const encodedNext = Buffer.from(next).toString("base64url")
    const stateWithNext = connect ? `${state}.${encodedNext}.connect` : `${state}.${encodedNext}`
    const redirectUrl = new URL(url)
    redirectUrl.searchParams.set("state", stateWithNext)
    const jar = await cookies()
    jar.set(STATE_COOKIE, stateWithNext, {
      httpOnly: true,
      sameSite: "lax",
      secure,
      path: "/",
      maxAge: 60 * 10,
    })
    if (refCode && REFERRAL_CODE_RE.test(refCode) && !jar.get(REFERRAL_COOKIE)?.value) {
      jar.set(REFERRAL_COOKIE, refCode, {
        httpOnly: true,
        sameSite: "lax",
        secure,
        path: "/",
        maxAge: 60 * 60 * 24 * 30,
      })
    }
    return NextResponse.redirect(redirectUrl)
  } catch (e) {
    return handleRouteError("api.auth.google.start", e)
  }
}
