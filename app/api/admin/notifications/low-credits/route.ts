import { NextRequest } from "next/server"

import { requireCronOrAdmin } from "@/lib/api/cron-auth"
import { handleRouteError, ok } from "@/lib/api/respond"
import { runLowCreditsSweep } from "@/lib/connected-business/notifications/low-credits"
import { withCronMonitoring } from "@/lib/admin/cron-monitor"

export const maxDuration = 300

async function run(request: NextRequest) {
  const via = await requireCronOrAdmin(request)
  const report = await runLowCreditsSweep()
  return ok({ report, via })
}

const handler = withCronMonitoring("notifications.low-credits", async (request: NextRequest) => {
  try {
    return await run(request)
  } catch (error) {
    return handleRouteError("api.admin.notifications.low-credits", error)
  }
})

export const GET = handler
export const POST = handler
