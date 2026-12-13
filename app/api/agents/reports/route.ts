import "server-only"

import { after } from "next/server"
import { requireUser } from "@/lib/auth/session"
import { handleRouteError, ok } from "@/lib/api/respond"
import { getAgentReportsData, runAgentSweep } from "@/lib/agents/service"

export const maxDuration = 300

export async function GET() {
  try {
    const user = await requireUser({ allowPlanless: true })
    // Opportunistic fast path: a founder visiting the dashboard is a good
    // moment to enqueue anything due, including hourly schedules on hosts whose
    // cron floor is daily.
    after(() => runAgentSweep({ limit: 3 }))
    return ok(await getAgentReportsData(user.id))
  } catch (error) {
    return handleRouteError("api.agents.reports", error)
  }
}
