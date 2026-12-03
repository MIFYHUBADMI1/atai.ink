import { NextRequest } from "next/server"

import { requireCronOrAdmin } from "@/lib/api/cron-auth"
import { handleRouteError, ok } from "@/lib/api/respond"
import { runWeeklyBusinessSummarySweep } from "@/lib/connected-business/notifications/weekly-summary"

export const maxDuration = 300

async function run(request: NextRequest) {
  const via = await requireCronOrAdmin(request)
  const report = await runWeeklyBusinessSummarySweep()
  return ok({ report, via })
}

export async function GET(request: NextRequest) {
  try {
    return await run(request)
  } catch (error) {
    return handleRouteError("api.admin.notifications.weekly-summary", error)
  }
}

export async function POST(request: NextRequest) {
  try {
    return await run(request)
  } catch (error) {
    return handleRouteError("api.admin.notifications.weekly-summary", error)
  }
}
