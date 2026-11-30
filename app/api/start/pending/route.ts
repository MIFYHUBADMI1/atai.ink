import { headers } from "next/headers"
import { getCurrentUser, requireUser } from "@/lib/auth/session"
import { ok, fail, handleRouteError } from "@/lib/api/respond"
import {
  savePendingStartServer,
  readPendingStartServer,
  clearPendingStartServer,
} from "@/lib/start/pending-store"
import type { PendingStart } from "@/lib/auth/client-intent"
import { safeNextPath } from "@/lib/auth/safe-next"

export async function GET() {
  try {
    const user = await getCurrentUser()
    const pending = await readPendingStartServer(user?.id)
    return ok({ pending })
  } catch (e) {
    return handleRouteError("api.start.pending.get", e)
  }
}

export async function POST(req: Request) {
  try {
    // Pending starts only matter after authentication; refusing anonymous
    // writes keeps visitors from seeding server-side state. The client keeps
    // its sessionStorage copy, which is what carries the OAuth/email handoff.
    const user = await requireUser()
    const body = (await req.json().catch(() => ({}))) as PendingStart
    if (!body?.prompt?.trim() || !safeNextPath(body.href, "")) {
      return fail("VALIDATION", "A valid pending start is required.", 422)
    }
    const forwardedProto = (await headers()).get("x-forwarded-proto")?.split(",")[0]?.trim()
    const secure = forwardedProto ? forwardedProto === "https" : new URL(req.url).protocol === "https:"
    await savePendingStartServer(body, user.id, { secure })
    return ok({ saved: true })
  } catch (e) {
    return handleRouteError("api.start.pending.save", e)
  }
}

export async function DELETE() {
  try {
    await clearPendingStartServer()
    return ok({ cleared: true })
  } catch (e) {
    return handleRouteError("api.start.pending.clear", e)
  }
}
