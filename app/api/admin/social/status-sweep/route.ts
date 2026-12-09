import "server-only"

export const maxDuration = 60

import type { NextRequest } from "next/server"
import { withCronMonitoring } from "@/lib/admin/cron-monitor"
import { requireCronOrAdmin } from "@/lib/api/cron-auth"
import { handleRouteError, ok } from "@/lib/api/respond"
import { processSocialStatusSync } from "@/lib/social/sync"

const handler = withCronMonitoring("social.status", async (request: NextRequest) => {
  try {
    await requireCronOrAdmin(request)
    const limit = Number(new URL(request.url).searchParams.get("limit") ?? 25) || 25
    return ok(await processSocialStatusSync({ limit }))
  } catch (error) {
    return handleRouteError("api.admin.social.status-sweep", error)
  }
})

export const GET = handler
export const POST = handler
