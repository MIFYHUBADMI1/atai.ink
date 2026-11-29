import "server-only"

import { NextResponse } from "next/server"
import { requireUser } from "@/lib/auth/session"
import { finishLovableOAuth } from "@/lib/connected-business/builders/lovable"
import { logger } from "@/lib/logging/logger"

export async function GET(req: Request, { params }: { params: Promise<{ businessId: string }> }) {
  const { businessId } = await params
  const url = new URL(req.url)
  const target = new URL(`/business/${businessId}/builder`, url.origin)
  try {
    const user = await requireUser()
    const code = url.searchParams.get("code")
    const state = url.searchParams.get("state")
    const error = url.searchParams.get("error")
    if (error) throw new Error(url.searchParams.get("error_description") ?? error)
    if (!code || !state) throw new Error("Lovable did not return an authorization code.")
    await finishLovableOAuth({ businessId, actorId: user.id, code, state })
    target.searchParams.set("lovable", "connected")
  } catch (error) {
    logger.warn("api.businesses.builders.lovable.callback", "Lovable OAuth failed", {
      message: error instanceof Error ? error.message : String(error),
    })
    target.searchParams.set("lovable", "error")
    target.searchParams.set("message", error instanceof Error ? error.message.slice(0, 200) : "Lovable connection failed.")
  }
  return NextResponse.redirect(target)
}
