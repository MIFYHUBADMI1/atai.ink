import { NextResponse, type NextRequest } from "next/server"

import { createSession, requireAdmin, sessionCookieScope, setSessionCookie } from "@/lib/auth/session"
import { demoCookieHeader } from "@/lib/demo/cookies"
import { seedDemoAccount } from "@/lib/demo/seed"
import { handleRouteError } from "@/lib/api/respond"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

async function startPrivateDemo() {
  await requireAdmin()
  const result = await seedDemoAccount("private")
  const token = await createSession(result.userId)
  const scope = await sessionCookieScope()
  const headers = new Headers()
  for (const header of await setSessionCookie(token)) headers.append("set-cookie", header)
  headers.append("set-cookie", demoCookieHeader("private", scope))
  return { result, headers }
}

export async function POST() {
  try {
    const { result, headers } = await startPrivateDemo()
    return NextResponse.json({ ok: true, redirect: "/dashboard", seeded: result.seeded }, { headers })
  } catch (error) {
    return handleRouteError("admin.demo.start", error)
  }
}

export async function GET(request: NextRequest) {
  try {
    const { headers } = await startPrivateDemo()
    return NextResponse.redirect(new URL("/dashboard", request.url), { headers })
  } catch (error) {
    return handleRouteError("admin.demo.start", error)
  }
}
