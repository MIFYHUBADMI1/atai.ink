import { NextRequest } from "next/server"
import { requireAdmin } from "@/lib/auth/session"
import { ok, handleRouteError } from "@/lib/api/respond"
import {
  runInfrastructureRenewalSweep,
  runInfrastructureStorageSweep,
} from "@/lib/infrastructure/service"

// One renewal charge and one storage refresh per due project.
export const maxDuration = 300

/**
 * Admin/cron: renew due infrastructure plans from Atai Credits, then refresh
 * storage usage and over-quota markers. Renewal runs before the expiration
 * sweep so a funded plan is not downgraded first.
 *
 * Auth:
 *  - POST: admin session (console trigger)
 *  - GET:  `Authorization: Bearer <CRON_SECRET>` (Vercel Cron)
 */
function cronAuthorized(request: NextRequest): boolean {
  const secret = process.env.CRON_SECRET
  if (!secret) return false
  return (request.headers.get("authorization") ?? "") === `Bearer ${secret}`
}

async function run(request: NextRequest) {
  const viaCron = cronAuthorized(request)
  if (!viaCron) await requireAdmin()
  const renewal = await runInfrastructureRenewalSweep()
  const storage = await runInfrastructureStorageSweep()
  return ok({ renewal, storage, via: viaCron ? "cron" : "admin" })
}

export async function GET(request: NextRequest) {
  try {
    return await run(request)
  } catch (e) {
    return handleRouteError("api.admin.infrastructure.billing-sweep", e)
  }
}

export async function POST(request: NextRequest) {
  try {
    return await run(request)
  } catch (e) {
    return handleRouteError("api.admin.infrastructure.billing-sweep", e)
  }
}
