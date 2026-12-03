import { NextRequest } from "next/server"

import { requireCronOrAdmin } from "@/lib/api/cron-auth"
import { handleRouteError, ok } from "@/lib/api/respond"
import { runLowCreditsSweep } from "@/lib/connected-business/notifications/low-credits"

export const maxDuration = 300

async function run(request: NextRequest) {
  const via = await requireCronOrAdmin(request)
  const report = await runLowCreditsSweep()
  return ok({ report, via })
}

export async function GET(request: NextRequest) {
  try {
    return await run(request)
  } catch (error) {
    return handleRouteError("api.admin.notifications.low-credits", error)
  }
}

export async function POST(request: NextRequest) {
  try {
    return await run(request)
  } catch (error) {
    return handleRouteError("api.admin.notifications.low-credits", error)
  }
}
