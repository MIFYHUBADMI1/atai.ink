import { z } from "zod"

import { handleRouteError, ok } from "@/lib/api/respond"
import { requireUser } from "@/lib/auth/session"
import { listApplications } from "@/lib/business/applications"
import { actorOf, requireWorkspace } from "@/lib/business/http"
import { listMembers } from "@/lib/business/members"
import { archiveBusiness, getBusiness, updateBusinessProfile } from "@/lib/business/service"
import { AppError } from "@/lib/errors"

const ProfileSchema = z
  .object({
    name: z.string().trim().min(1).max(120).optional(),
    description: z.string().trim().max(280).optional(),
    industry: z.string().trim().max(60).optional(),
  })
  .refine((value) => Object.values(value).some((entry) => entry !== undefined), "Nothing to update.")

export async function GET(_request: Request, { params }: { params: Promise<{ businessId: string }> }) {
  try {
    const user = await requireUser()
    await requireWorkspace(user.id, "read")
    const { businessId } = await params
    const actor = actorOf(user)

    const [business, applications, members] = await Promise.all([
      getBusiness({ businessId, actor }),
      listApplications({ businessId, actor }),
      listMembers({ businessId, actor }),
    ])
    return ok({ business, applications, members })
  } catch (error) {
    return handleRouteError("businesses.get", error)
  }
}

export async function PATCH(request: Request, { params }: { params: Promise<{ businessId: string }> }) {
  try {
    const user = await requireUser()
    await requireWorkspace(user.id, "write")
    const { businessId } = await params

    const parsed = ProfileSchema.safeParse(await request.json().catch(() => null))
    if (!parsed.success) {
      throw new AppError("VALIDATION", parsed.error.issues[0]?.message ?? "Check the profile values and try again.")
    }

    const business = await updateBusinessProfile({ businessId, actor: actorOf(user), ...parsed.data })
    return ok({ business })
  } catch (error) {
    return handleRouteError("businesses.profile", error)
  }
}

export async function DELETE(_request: Request, { params }: { params: Promise<{ businessId: string }> }) {
  try {
    const user = await requireUser()
    await requireWorkspace(user.id, "write")
    const { businessId } = await params

    const business = await archiveBusiness({ businessId, actor: actorOf(user) })
    return ok({ business })
  } catch (error) {
    return handleRouteError("businesses.archive", error)
  }
}
