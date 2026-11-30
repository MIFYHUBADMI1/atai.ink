import { ok, handleRouteError } from "@/lib/api/respond"
import { requireUser } from "@/lib/auth/session"
import { requireBusinessAccess } from "@/lib/business/access"
import { requireWorkspace } from "@/lib/business/http"
import { userActor } from "@/lib/business/permissions"
import { resolveBusinessAnchor } from "@/lib/connected-business/anchor"
import { builderDashboard } from "@/lib/connected-business/builders/service"
import { withoutMongoId } from "@/lib/connected-business/client-docs"
import { businessSections } from "@/lib/connected-business/sections"
import type { BusinessSnapshot } from "@/lib/connected-business/snapshot"
import { buildIntakeView } from "@/lib/existing-business/view"
import { listProjectDomains } from "@/lib/domain/service"
import { store } from "@/lib/store/store"

export const dynamic = "force-dynamic"

/**
 * The business workspace's shared client snapshot.
 *
 * It is deliberately one authorised read of the same rows the pages use, not a
 * second source of truth. The browser store hydrates from it, mutations refresh
 * it, and the three-minute loop re-reads it. Every field is still gated by the
 * member's permissions.
 */
export async function GET(req: Request, { params }: { params: Promise<{ businessId: string }> }) {
  try {
    const user = await requireUser()
    await requireWorkspace(user.id, "read")

    const { businessId } = await params
    const include = new Set((new URL(req.url).searchParams.get("include") ?? "").split(",").filter(Boolean))
    const actor = userActor(user.id)
    const access = await requireBusinessAccess({ businessId, actor, permission: "business.read" })
    const business = withoutMongoId(access.business)
    const sections = await businessSections({ businessId, actor })

    let anchor: Awaited<ReturnType<typeof resolveBusinessAnchor>> | null = null
    try {
      anchor = await resolveBusinessAnchor({ businessId, actor, permission: "business.read" })
    } catch {
      anchor = null
    }

    let builder: Awaited<ReturnType<typeof builderDashboard>> | null | undefined
    let view: ReturnType<typeof buildIntakeView> | null | undefined
    if (anchor) {
      const project = await store.getProject(anchor.projectId)
      if (project) {
        if (include.has("view")) {
          const domains = await listProjectDomains(anchor.projectId)
          view = buildIntakeView(project, domains)
        }
        if (include.has("builder") && access.permissions.has("integrations.manage")) {
          builder = await builderDashboard({ businessId, actor }).catch(() => null)
        }
      }
    }

    const snapshot: BusinessSnapshot = {
      business,
      applications: sections.applications,
      archivedApplications: sections.archivedApplications,
      members: sections.members,
      builder,
      view,
    }
    return ok(snapshot)
  } catch (error) {
    return handleRouteError("api.businesses.snapshot", error)
  }
}
