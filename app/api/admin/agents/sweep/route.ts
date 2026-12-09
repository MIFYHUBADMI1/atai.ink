import type { NextRequest } from "next/server"
import { requireCronOrAdmin } from "@/lib/api/cron-auth"
import { handleRouteError, ok } from "@/lib/api/respond"
import { runAgentSweep } from "@/lib/agents/service"

export const maxDuration = 300

export async function GET(req: NextRequest) {
  try {
    await requireCronOrAdmin(req)
    return ok(await runAgentSweep({ limit: 5 }))
  } catch (error) {
    return handleRouteError("api.admin.agents.sweep", error)
  }
}
