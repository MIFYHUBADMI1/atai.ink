import { requireUser } from "@/lib/auth/session"
import { ok, fail, handleRouteError } from "@/lib/api/respond"
import { usersCol } from "@/lib/db/collections"
import { store } from "@/lib/store/store"
import type { UserOnboarding } from "@/lib/types/db"
import { parseOnboardingProfile } from "@/lib/onboarding/profile"
import { projectIdFromActivationDestination } from "@/lib/onboarding/state"

/**
 * POST /api/auth/onboarding
 *
 * Server is the source of truth.
 * - dismissed: overlay skipped — does NOT count as product activation
 * - activated: a project was created — sets completedAt
 *
 * Every field is written independently. Overlapping client saves are normal
 * (the mission saves quietly on every beat), and a whole-object write from an
 * older request would otherwise erase answers the founder gave after it.
 */
export async function POST(req: Request) {
  try {
    const user = await requireUser()

    const body = (await req.json().catch(() => ({}))) as {
      businessDescription?: string
      role?: string
      destination?: string
      source?: string
      signalType?: "url" | "idea"
      businessGoal?: string
      revenueTarget?: string
      targetUsers?: string
      effortScale?: number
      hoursPerDay?: string
      intent?: string
      selectedPlanId?: string
      path?: string
      dismissed?: boolean
      activated?: boolean
    }

    if (body.dismissed !== undefined && typeof body.dismissed !== "boolean") {
      return fail("VALIDATION", "dismissed must be a boolean.", 422)
    }
    if (body.activated !== undefined && typeof body.activated !== "boolean") {
      return fail("VALIDATION", "activated must be a boolean.", 422)
    }
    if (body.dismissed && body.activated) {
      return fail("VALIDATION", "Cannot dismiss and activate in the same request.", 422)
    }

    const activated = body.activated === true
    const dismissed = body.dismissed === true
    let destination: string | undefined

    if (body.destination !== undefined) {
      if (typeof body.destination !== "string") {
        return fail("VALIDATION", "destination must be an internal project path.", 422)
      }
      const projectId = projectIdFromActivationDestination(body.destination)
      if (!projectId) {
        return fail("VALIDATION", "destination must be an internal project path.", 422)
      }
      const project = await store.getProject(projectId)
      if (!project || project.userId !== user.id) {
        return fail("VALIDATION", "Activation must point at one of your projects.", 422)
      }
      if (!activated) {
        return fail("VALIDATION", "destination is only valid with activation.", 422)
      }
      destination = body.destination.trim()
    }

    if (activated && !destination) {
      return fail("VALIDATION", "Activation requires a project destination.", 422)
    }

    const parsed = parseOnboardingProfile(body)
    const col = await usersCol()
    const existing = (user.onboarding ?? {}) as UserOnboarding
    const now = Date.now()
    const next: UserOnboarding = { ...existing }
    const set: Record<string, unknown> = { updatedAt: now }

    function apply(field: keyof UserOnboarding, value: UserOnboarding[keyof UserOnboarding] | undefined) {
      if (value === undefined) return
      set[`onboarding.${field}`] = value
      ;(next as Record<string, unknown>)[field] = value
    }

    apply("businessDescription", parsed.businessDescription)
    apply("role", parsed.role)
    apply("destination", destination)
    apply("source", parsed.source)
    apply("signalType", parsed.signalType)
    apply("businessGoal", parsed.businessGoal)
    apply("revenueTarget", parsed.revenueTarget)
    apply("targetUsers", parsed.targetUsers)
    apply("effortScale", parsed.effortScale)
    apply("hoursPerDay", parsed.hoursPerDay)
    apply("intent", parsed.intent)
    apply("selectedPlanId", parsed.selectedPlanId)
    apply("path", parsed.path)

    if (dismissed) {
      const dismissedAt = existing.dismissedAt ?? now
      set["onboarding.dismissedAt"] = dismissedAt
      next.dismissedAt = dismissedAt
    }
    if (activated) {
      const completedAt = existing.completedAt ?? now
      set["onboarding.completedAt"] = completedAt
      next.completedAt = completedAt
    }

    await col.updateOne({ id: user.id }, { $set: set })

    return ok({ saved: true, onboarding: next })
  } catch (e) {
    return handleRouteError("api.auth.onboarding", e)
  }
}
