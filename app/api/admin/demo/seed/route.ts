import { NextResponse, type NextRequest } from "next/server"

import { requireAdmin } from "@/lib/auth/session"
import { seedDemoAccount } from "@/lib/demo/seed"
import { DEMO_KINDS, type DemoKind } from "@/lib/demo/constants"
import { fail, handleRouteError } from "@/lib/api/respond"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

export async function POST(request: NextRequest) {
  try {
    await requireAdmin()
    const body = await request.json().catch(() => ({})) as { kind?: string; force?: boolean }
    const kind = (body.kind ?? "private") as DemoKind
    if (!DEMO_KINDS.includes(kind)) {
      return fail("VALIDATION", "Unknown demo kind.", 400)
    }
    const result = await seedDemoAccount(kind, { force: body.force === true })
    return NextResponse.json({ ok: true, ...result })
  } catch (error) {
    return handleRouteError("admin.demo.seed", error)
  }
}
