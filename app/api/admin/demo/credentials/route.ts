import { NextResponse } from "next/server"

import { requireAdmin } from "@/lib/auth/session"
import { handleRouteError } from "@/lib/api/respond"
import { DEMO_PRIVATE_EMAIL, DEMO_PRIVATE_PASSWORD } from "@/lib/demo/credentials"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

export async function GET() {
  try {
    await requireAdmin()
    return NextResponse.json({
      ok: true,
      credentials: { email: DEMO_PRIVATE_EMAIL, password: DEMO_PRIVATE_PASSWORD },
    })
  } catch (error) {
    return handleRouteError("admin.demo.credentials", error)
  }
}
