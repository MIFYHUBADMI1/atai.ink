import type { NextRequest } from "next/server"
import { requireAdmin } from "@/lib/auth/session"
import { handleRouteError, ok } from "@/lib/api/respond"
import { getCronMonitorData } from "@/lib/admin/cron-monitor"

export const dynamic = "force-dynamic"

export async function GET(request: NextRequest) {
  try {
    await requireAdmin()
    const url = new URL(request.url)
    const limit = Number(url.searchParams.get("limit") ?? 60)
    return ok(
      await getCronMonitorData({
        limit: Number.isFinite(limit) ? limit : 60,
        ...(url.searchParams.get("jobId") ? { jobId: url.searchParams.get("jobId")! } : {}),
        ...(url.searchParams.get("status") ? { status: url.searchParams.get("status")! } : {}),
      }),
    )
  } catch (error) {
    return handleRouteError("api.admin.cron", error)
  }
}
