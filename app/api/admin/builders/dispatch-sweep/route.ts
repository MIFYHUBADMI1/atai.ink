import "server-only"

import type { NextRequest } from "next/server"
import { requireCronOrAdmin } from "@/lib/api/cron-auth"
import { handleRouteError, ok } from "@/lib/api/respond"
import { processBuilderDispatchJobs } from "@/lib/connected-business/builders/service"

export async function GET(request: NextRequest) {
  try {
    await requireCronOrAdmin(request)
    return ok(await processBuilderDispatchJobs({ limit: 5 }))
  } catch (error) {
    return handleRouteError("api.admin.builders.dispatch-sweep", error)
  }
}

export const POST = GET
