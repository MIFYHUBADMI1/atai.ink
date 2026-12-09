import "server-only"

import type { NextRequest } from "next/server"
import { requireCronOrAdmin } from "@/lib/api/cron-auth"
import { handleRouteError, ok } from "@/lib/api/respond"
import { processBuilderStatusSync } from "@/lib/connected-business/builders/service"
import { withCronMonitoring } from "@/lib/admin/cron-monitor"

const handler = withCronMonitoring("builders.status", async (request: NextRequest) => {
  try {
    await requireCronOrAdmin(request)
    return ok(await processBuilderStatusSync({ limit: 5 }))
  } catch (error) {
    return handleRouteError("api.admin.builders.status-sweep", error)
  }
})

export const GET = handler
export const POST = handler
