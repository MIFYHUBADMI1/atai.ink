import "server-only"

import { NextResponse } from "next/server"
import { requireUser } from "@/lib/auth/session"
import { finishLovableOAuth, lovableOAuthBusinessId } from "@/lib/connected-business/builders/lovable"
import { logger } from "@/lib/logging/logger"

export async function GET(req: Request) {
  const url = new URL(req.url)
  const code = url.searchParams.get("code")
  const state = url.searchParams.get("state")
  const oauthError = url.searchParams.get("error")
  let businessId: string | null = null

  try {
    const user = await requireUser()
    if (!state) throw new Error("Lovable did not return OAuth state.")
    businessId = await lovableOAuthBusinessId(state)
    if (oauthError) throw new Error(url.searchParams.get("error_description") ?? oauthError)
    if (!code) throw new Error("Lovable did not return an authorization code.")
    const connection = await finishLovableOAuth({ actorId: user.id, code, state })
    businessId = connection.businessId
    const target = new URL(`/business/${businessId}/builder`, url.origin)
    target.searchParams.set("lovable", "connected")
    return NextResponse.redirect(target)
  } catch (error) {
    logger.warn("api.builders.lovable.callback", "Lovable OAuth failed", {
      message: error instanceof Error ? error.message : String(error),
    })
    const target = businessId ? new URL(`/business/${businessId}/builder`, url.origin) : new URL("/projects", url.origin)
    target.searchParams.set("lovable", "error")
    target.searchParams.set("message", error instanceof Error ? error.message.slice(0, 200) : "Lovable connection failed.")
    return NextResponse.redirect(target)
  }
}
