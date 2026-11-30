import { destroyCurrentSession } from "@/lib/auth/session"
import { applySessionCookieHeaders } from "@/lib/auth/session-cookie"
import { ok, handleRouteError } from "@/lib/api/respond"

export async function POST() {
  try {
    const cookieHeaders = await destroyCurrentSession()
    // Clear-Site-Data instructs the browser to wipe its HTTP cache, cookies,
    // and storage for this origin — preventing stale authenticated responses
    // from being served after the session cookie has been destroyed.
    return applySessionCookieHeaders(ok({ success: true }, {
      headers: {
        "Clear-Site-Data": '"cache", "cookies", "storage"',
        "Cache-Control": "no-store",
      },
    }), cookieHeaders)
  } catch (e) {
    return handleRouteError("api.auth.logout", e)
  }
}
