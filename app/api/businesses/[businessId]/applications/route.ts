import { z } from "zod"

import { handleRouteError, ok } from "@/lib/api/respond"
import { requireUser } from "@/lib/auth/session"
import { createApplication, listApplications } from "@/lib/business/applications"
import { actorOf, requireWorkspace } from "@/lib/business/http"
import { requireBusinessAccess } from "@/lib/business/access"
import { verifiedHostnameForBusiness } from "@/lib/connected-business/anchor"
import { isSharedHostingHost } from "@/lib/domain/host"
import { APPLICATION_KINDS } from "@/lib/types/business"
import { AppError } from "@/lib/errors"

// Subdomains only: a new application is an address on the business's own
// domain, never a path on someone else's host.
const CreateApplicationSchema = z.object({
  name: z.string().trim().min(1).max(120),
  kind: z.enum(APPLICATION_KINDS),
  url: z.string().trim().min(1).max(2048),
})

export async function GET(_request: Request, { params }: { params: Promise<{ businessId: string }> }) {
  try {
    const user = await requireUser()
    await requireWorkspace(user.id, "read")
    const { businessId } = await params
    return ok({ applications: await listApplications({ businessId, actor: actorOf(user) }) })
  } catch (error) {
    return handleRouteError("businesses.applications.list", error)
  }
}

export async function POST(request: Request, { params }: { params: Promise<{ businessId: string }> }) {
  try {
    const user = await requireUser()
    await requireWorkspace(user.id, "write")
    const { businessId } = await params

    const parsed = CreateApplicationSchema.safeParse(await request.json().catch(() => null))
    if (!parsed.success) throw new AppError("VALIDATION", "Check the application's name and address.")

    // Authorise before any feature check: an archived business must answer 403
    // for every write, not a 422 about the address.
    const actor = actorOf(user)
    await requireBusinessAccess({ businessId, actor, permission: "apps.manage" })

    // A proved apex is what allows a sibling subdomain to be registered. With
    // no proof there is no domain to belong to, and a shared host has no
    // sibling subdomains that belong to this business.
    const verifiedHost = await verifiedHostnameForBusiness(businessId)
    if (!verifiedHost) {
      throw new AppError("VALIDATION", "Prove the business's domain before adding a subdomain.")
    }
    if (isSharedHostingHost(verifiedHost)) {
      throw new AppError(
        "APPLICATION_DOMAIN_MISMATCH",
        "This business runs on a shared host, so it has no subdomains of its own to add.",
      )
    }

    const application = await createApplication({
      businessId,
      actor,
      ...parsed.data,
      sameSiteAs: verifiedHost,
    })
    return ok({ application }, { status: 201 })
  } catch (error) {
    return handleRouteError("businesses.applications.create", error)
  }
}
