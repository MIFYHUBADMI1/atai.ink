import "server-only"

import { z } from "zod"

import { fail, handleRouteError, ok } from "@/lib/api/respond"
import { requireUser } from "@/lib/auth/session"
import { actorOf, requireWorkspace } from "@/lib/business/http"
import {
  markOnboardingStepComplete,
  unmarkOnboardingStepComplete,
} from "@/lib/connected-business/onboarding"

/**
 * "Getting started" progress, addressed by business.
 *
 * POST marks a step complete by hand; DELETE clears that mark. Both are
 * membership-gated and validate the step id against the roadmap, so a request
 * cannot write an arbitrary key onto the business document. Evidence-derived
 * completion is never written here.
 */

const BodySchema = z.object({ stepId: z.string().min(1).max(64) }).strip()

async function readStepId(req: Request) {
  const parsed = BodySchema.safeParse(await req.json().catch(() => ({})))
  if (!parsed.success) return null
  return parsed.data.stepId
}

export async function POST(req: Request, { params }: { params: Promise<{ businessId: string }> }) {
  try {
    const user = await requireUser()
    await requireWorkspace(user.id, "write")
    const { businessId } = await params
    const stepId = await readStepId(req)
    if (!stepId) return fail("VALIDATION", "A step id is required.", 422)

    await markOnboardingStepComplete({ businessId, actor: actorOf(user), stepId })
    return ok({ completed: true, stepId })
  } catch (e) {
    return handleRouteError("api.businesses.onboarding.post", e)
  }
}

export async function DELETE(req: Request, { params }: { params: Promise<{ businessId: string }> }) {
  try {
    const user = await requireUser()
    await requireWorkspace(user.id, "write")
    const { businessId } = await params
    const stepId = await readStepId(req)
    if (!stepId) return fail("VALIDATION", "A step id is required.", 422)

    await unmarkOnboardingStepComplete({ businessId, actor: actorOf(user), stepId })
    return ok({ completed: false, stepId })
  } catch (e) {
    return handleRouteError("api.businesses.onboarding.delete", e)
  }
}
