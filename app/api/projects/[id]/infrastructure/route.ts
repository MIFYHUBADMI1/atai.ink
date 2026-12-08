import { ok, fail, handleRouteError } from "@/lib/api/respond"
import { requireUser } from "@/lib/auth/session"
import { store } from "@/lib/store/store"
import { activatePlan, getProjectInfrastructure } from "@/lib/infrastructure/service"
import { getInfrastructurePlanWithRuntimePrice, ALL_PLAN_ORDER } from "@/lib/infrastructure/plans"
import { scopedIntentKey } from "@/lib/billing/operation-identity"
import { evaluateInfrastructureAccess } from "@/lib/infrastructure/access"
import type { InfrastructurePlanId } from "@/lib/infrastructure/plans"
import {
  authorizeInfrastructureTier,
  entitlementDenial,
  infrastructureTierRank,
} from "@/lib/billing/entitlements/require"
import { resolveEntitlements } from "@/lib/billing/entitlements/service"

/**
 * GET /api/projects/:id/infrastructure
 * Returns the project's current infrastructure subscription and available plans.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser()
    const { id } = await params

    const project = await store.getProject(id)
    if (!project || project.userId !== user.id) return fail("UNAUTHORIZED", "Project not found.", 404)

    const subscription = await getProjectInfrastructure(id)
    const entitlements = await resolveEntitlements(user.id).catch(() => null)
    const maxRank = entitlements?.infra.maxTier
      ? infrastructureTierRank(entitlements.infra.maxTier)
      : null

    // Build available plans list (with admin-configured prices). A plan above
    // the account's infrastructure ceiling is not offered; the current plan
    // stays visible so the founder can see what they already have.
    const plans = (
      await Promise.all(ALL_PLAN_ORDER.map(async (planId) => {
        const plan = await getInfrastructurePlanWithRuntimePrice(planId)
        if (!plan) return null
        const isCurrent = subscription?.planId === plan.id
        if (!isCurrent && maxRank !== null && infrastructureTierRank(plan.id) > maxRank) {
          return null
        }
        return {
          id: plan.id,
          name: plan.name,
          storageLabel: plan.storageLabel,
          storageBytes: plan.storageBytes,
          AtaiPrice: plan.AtaiPrice,
          description: plan.description,
          isPaid: plan.isPaid,
          isCurrent,
        }
      }))
    ).filter(Boolean)

    return ok({
      subscription,
      access: evaluateInfrastructureAccess(subscription),
      plans,
      hasTotalumProject: Boolean(project.totalumProjectId),
    })
  } catch (e) {
    return handleRouteError("api.projects.infrastructure", e)
  }
}

/**
 * POST /api/projects/:id/infrastructure
 * Subscribe to or change an infrastructure plan.
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser()
    const { id } = await params

    const body = (await req.json().catch(() => ({}))) as {
      planId?: string
      requestId?: unknown
      renewal?: unknown
    }
    const planId = body.planId?.trim().toLowerCase()

    if (!planId) return fail("VALIDATION", "Plan ID is required.", 422)

    const plan = await getInfrastructurePlanWithRuntimePrice(planId)
    if (!plan) return fail("VALIDATION", "Invalid plan.", 422)

    const tierDenied = entitlementDenial(
      await authorizeInfrastructureTier(user.id, plan.id),
    )
    if (tierDenied) return fail(tierDenied.code, tierDenied.message, 402)

    // Optional client intent id — validated + scoped by the authenticated user
    // and the ownership-checked project inside `scopedIntentKey`. Identity
    // only, never authorization.
    const intentKey = scopedIntentKey(body.requestId, {
      userId: user.id,
      operation: "infrastructure_plan",
      projectId: id,
    })

    const result = await activatePlan(id, user.id, planId as InfrastructurePlanId, intentKey, {
      renewal: body.renewal === true,
    })

    if (!result.success) return fail("ACTIVATION_FAILED", result.message, 400)

    return ok({ message: result.message, planId: plan.id })
  } catch (e) {
    return handleRouteError("api.projects.infrastructure.subscribe", e)
  }
}
