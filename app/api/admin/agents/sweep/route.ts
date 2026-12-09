import type { NextRequest } from "next/server"
import { requireCronOrAdmin } from "@/lib/api/cron-auth"
import { handleRouteError, ok } from "@/lib/api/respond"
import { runAgentSweep } from "@/lib/agents/service"
import { withCronMonitoring } from "@/lib/admin/cron-monitor"

export const maxDuration = 300

const handler = withCronMonitoring("agents.sweep", async (req: NextRequest) => {
  try {
    await requireCronOrAdmin(req)
    return ok(await runAgentSweep({ limit: 5 }))
  } catch (error) {
    return handleRouteError("api.admin.agents.sweep", error)
  }
})

export const GET = handler
export const POST = handler
