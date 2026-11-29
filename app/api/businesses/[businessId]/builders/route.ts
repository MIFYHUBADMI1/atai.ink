import "server-only"

import { after } from "next/server"
import { z } from "zod"

import { fail, handleRouteError, ok } from "@/lib/api/respond"
import { requireUser } from "@/lib/auth/session"
import { actorOf, requireWorkspace } from "@/lib/business/http"
import { BuilderProviderError } from "@/lib/connected-business/builders/providers"
import {
  builderDashboard,
  connectBuilder,
  processBuilderDispatchJobs,
  processBuilderStatusSync,
} from "@/lib/connected-business/builders/service"
import { BUILDER_PROVIDERS } from "@/lib/types/builder"

const ConnectSchema = z
  .object({
    provider: z.enum(BUILDER_PROVIDERS),
    repoOwner: z.string().max(100).optional(),
    repoName: z.string().max(100).optional(),
    branch: z.string().max(100).optional(),
    apiKey: z.string().max(500).optional(),
    projectUrl: z.string().max(500).optional(),
  })
  .strip()

export async function GET(req: Request, { params }: { params: Promise<{ businessId: string }> }) {
  try {
    const user = await requireUser()
    await requireWorkspace(user.id, "read")
    const { businessId } = await params
    const url = new URL(req.url)
    const priority = url.searchParams.get("priority")
    const priorityIndex = priority === null ? undefined : Number.parseInt(priority, 10)
    const dashboard = await builderDashboard({
      businessId,
      actor: actorOf(user),
      ...(priorityIndex !== undefined && Number.isFinite(priorityIndex) ? { priorityIndex } : {}),
      includeRepositoryContext: true,
    })
    after(async () => {
      await Promise.allSettled([
        processBuilderDispatchJobs({ limit: 2 }),
        processBuilderStatusSync({ limit: 2 }),
      ])
    })
    return ok(dashboard)
  } catch (error) {
    return handleRouteError("api.businesses.builders.get", error)
  }
}

export async function POST(req: Request, { params }: { params: Promise<{ businessId: string }> }) {
  try {
    const user = await requireUser()
    await requireWorkspace(user.id, "write")
    const { businessId } = await params
    const parsed = ConnectSchema.safeParse(await req.json().catch(() => ({})))
    if (!parsed.success) return fail("VALIDATION", "Check the builder details and try again.", 422)
    const connection = await connectBuilder({
      businessId,
      actor: actorOf(user),
      ...parsed.data,
    })
    return ok({ connection })
  } catch (error) {
    if (error instanceof BuilderProviderError) return fail(error.code, error.message, error.status)
    return handleRouteError("api.businesses.builders.post", error)
  }
}
