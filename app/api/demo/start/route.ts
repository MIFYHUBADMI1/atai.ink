import { NextResponse, type NextRequest } from "next/server"

import { createSession, sessionCookieScope, setSessionCookie } from "@/lib/auth/session"
import { tryConsumeRateLimit } from "@/lib/auth/rate-limit"
import { demoCookieHeader } from "@/lib/demo/cookies"
import { seedDemoAccount } from "@/lib/demo/seed"
import { handleRouteError } from "@/lib/api/respond"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

function clientIdentifier(request: NextRequest): string {
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim()
  return forwarded || request.headers.get("x-real-ip") || "anonymous"
}

async function startDemo(request: NextRequest) {
  await tryConsumeRateLimit({
    action: "demo_start",
    identifier: clientIdentifier(request),
    limit: 8,
    windowMs: 60_000,
  })

  const result = await seedDemoAccount("public")
  const token = await createSession(result.userId)
  const scope = await sessionCookieScope()
  const headers = new Headers()
  for (const header of await setSessionCookie(token)) headers.append("set-cookie", header)
  headers.append("set-cookie", demoCookieHeader("public", scope))
  return { result, headers }
}

export async function POST(request: NextRequest) {
  try {
    const { result, headers } = await startDemo(request)
    return NextResponse.json(
      { ok: true, redirect: "/dashboard", demo: "public", seeded: result.seeded },
      { headers },
    )
  } catch (error) {
    return handleRouteError("demo.start", error)
  }
}

export async function GET(request: NextRequest) {
  try {
    const { headers } = await startDemo(request)
    return NextResponse.redirect(new URL("/dashboard", request.url), { headers })
  } catch (error) {
    return handleRouteError("demo.start", error)
  }
}
