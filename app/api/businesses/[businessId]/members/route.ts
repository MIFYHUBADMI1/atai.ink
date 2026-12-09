import { z } from "zod"

import { handleRouteError, ok } from "@/lib/api/respond"
import { requireUser } from "@/lib/auth/session"
import { findUserByEmail, findUserById } from "@/lib/auth/users"
import { requireBusinessAccess } from "@/lib/business/access"
import { actorOf, requireWorkspace } from "@/lib/business/http"
import { addMember, listMembers } from "@/lib/business/members"
import { withMemberIdentities } from "@/lib/business/member-identity"
import { BUSINESS_ROLES } from "@/lib/types/business"
import { AppError } from "@/lib/errors"

const ScopeSchema = z.union([
  z.object({ kind: z.literal("all") }),
  z.object({ kind: z.literal("applications"), applicationIds: z.array(z.string().min(1)).min(1) }),
])

const AddMemberSchema = z
  .object({
    userId: z.string().trim().min(1).optional(),
    email: z.string().trim().email().optional(),
    role: z.enum(BUSINESS_ROLES),
    scope: ScopeSchema.optional(),
  })
  .refine((value) => Boolean(value.userId) !== Boolean(value.email), "Enter a user id or an email, not both.")

export async function GET(_request: Request, { params }: { params: Promise<{ businessId: string }> }) {
  try {
    const user = await requireUser()
    await requireWorkspace(user.id, "read")
    const { businessId } = await params
    const members = await listMembers({ businessId, actor: actorOf(user) })
    return ok({ members: await withMemberIdentities(members) })
  } catch (error) {
    return handleRouteError("businesses.members.list", error)
  }
}

export async function POST(request: Request, { params }: { params: Promise<{ businessId: string }> }) {
  try {
    const user = await requireUser()
    await requireWorkspace(user.id, "write")
    const { businessId } = await params

    const parsed = AddMemberSchema.safeParse(await request.json().catch(() => null))
    if (!parsed.success) {
      throw new AppError("VALIDATION", parsed.error.issues[0]?.message ?? "Check the person and the role.")
    }

    // Authorise before resolving an address, so a non-owner cannot use the
    // error to discover whether an email has an Atai account.
    await requireBusinessAccess({ businessId, actor: actorOf(user), permission: "members.manage" })

    const target = parsed.data.email
      ? await findUserByEmail(parsed.data.email)
      : await findUserById(parsed.data.userId!)
    if (!target) {
      throw new AppError(
        "VALIDATION",
        parsed.data.email
          ? "No Atai account uses that email yet. Ask them to create an account first."
          : "No Atai account uses that user id.",
      )
    }

    const member = await addMember({
      businessId,
      actor: actorOf(user),
      userId: target.id,
      role: parsed.data.role,
      scope: parsed.data.scope,
    })
    const [view] = await withMemberIdentities([member])
    return ok({ member: view }, { status: 201 })
  } catch (error) {
    return handleRouteError("businesses.members.add", error)
  }
}
