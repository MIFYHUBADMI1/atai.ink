import { fail, handleRouteError, ok } from "@/lib/api/respond"
import { requireUser } from "@/lib/auth/session"
import { actorOf, requireWorkspace } from "@/lib/business/http"
import { readAnalyticsConsent, setAnalyticsConsent } from "@/lib/analytics/consent"
import { isAnalyticsInsightsEnabledForUser } from "@/lib/analytics/feature-flags"
import { resolveBusinessAnchorProject } from "@/lib/connected-business/anchor"

/**
 * GET/PATCH /api/businesses/:businessId/analytics-consent
 *
 * The founder's permission for the AI team and co-founder to read this
 * business's product analytics. It is stored on the anchor project — the same
 * flag the build surface's Intelligence page flips — so the operate surface is
 * not the one place where analytics access can never be granted.
 *
 * Reading the current state is `growth.read`; changing it is the owner's
 * decision (`business.manage`). The route never returns analytics data.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ businessId: string }> }) {
  try {
    const user = await requireUser()
    await requireWorkspace(user.id, "read")
    const { businessId } = await params

    const { project } = await resolveBusinessAnchorProject({
      businessId,
      actor: actorOf(user),
      permission: "growth.read",
    })
    const consent = readAnalyticsConsent(project)
    return ok({
      enabled: consent.enabled,
      updatedAt: consent.updatedAt || null,
      featureAvailable: isAnalyticsInsightsEnabledForUser(user.id),
    })
  } catch (error) {
    return handleRouteError("businesses.analytics-consent.get", error)
  }
}

export async function PATCH(req: Request, { params }: { params: Promise<{ businessId: string }> }) {
  try {
    const user = await requireUser()
    await requireWorkspace(user.id, "write")
    const { businessId } = await params

    const { project, ownerId } = await resolveBusinessAnchorProject({
      businessId,
      actor: actorOf(user),
      permission: "business.manage",
    })

    const body = (await req.json().catch(() => ({}))) as { enabled?: unknown }
    if (typeof body.enabled !== "boolean") {
      return fail("VALIDATION", "enabled must be a boolean.", 422)
    }

    const consent = await setAnalyticsConsent(project.id, ownerId, body.enabled)
    if (!consent) {
      return fail("BUSINESS_NOT_MIGRATED", "This business has no owning account.", 409)
    }

    return ok({
      enabled: consent.enabled,
      updatedAt: consent.updatedAt,
      message: consent.enabled
        ? "Your AI team and co-founder can now read this business's product analytics."
        : "Your AI team and co-founder can no longer read this business's product analytics.",
    })
  } catch (error) {
    return handleRouteError("businesses.analytics-consent.patch", error)
  }
}
