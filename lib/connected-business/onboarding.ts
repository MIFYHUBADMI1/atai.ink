import "server-only"

import { requireBusinessAccess } from "@/lib/business/access"
import type { Actor } from "@/lib/business/permissions"
import { businessesCol } from "@/lib/db/collections"
import { AppError } from "@/lib/errors"
import type { BusinessDoc } from "@/lib/types/business"
import { isRoadmapStepId } from "./onboarding-roadmap"

/**
 * The one writer for "Getting started" progress a founder marks by hand.
 *
 * Evidence-based completion (a publishable key, a recorded event) is derived on
 * read and never stored. This module only records a founder's explicit "this is
 * done" — so the record is always a human decision, never an inference.
 */

export function onboardingCompletedStepIds(business: Pick<BusinessDoc, "onboarding">): string[] {
  return Object.keys(business.onboarding?.steps ?? {})
}

function assertKnownStep(stepId: string): void {
  if (!isRoadmapStepId(stepId)) {
    throw new AppError("VALIDATION", "Unknown onboarding step.", 422)
  }
}

export async function markOnboardingStepComplete(input: {
  businessId: string
  actor: Actor
  stepId: string
  now?: number
}): Promise<void> {
  assertKnownStep(input.stepId)
  await requireBusinessAccess({
    businessId: input.businessId,
    actor: input.actor,
    permission: "business.read",
  })

  const now = input.now ?? Date.now()
  const updated = await (await businessesCol()).findOneAndUpdate(
    { id: input.businessId },
    {
      $set: {
        [`onboarding.steps.${input.stepId}`]: {
          completedAt: now,
          completedBy: input.actor.id,
          source: "manual",
        },
        "onboarding.updatedAt": now,
      },
    },
    { returnDocument: "after" },
  )
  if (!updated) throw new AppError("NOT_FOUND", "Business not found.", 404)
}

export async function unmarkOnboardingStepComplete(input: {
  businessId: string
  actor: Actor
  stepId: string
  now?: number
}): Promise<void> {
  assertKnownStep(input.stepId)
  await requireBusinessAccess({
    businessId: input.businessId,
    actor: input.actor,
    permission: "business.read",
  })

  const now = input.now ?? Date.now()
  const updated = await (await businessesCol()).findOneAndUpdate(
    { id: input.businessId },
    {
      $unset: { [`onboarding.steps.${input.stepId}`]: "" },
      $set: { "onboarding.updatedAt": now },
    },
    { returnDocument: "after" },
  )
  if (!updated) throw new AppError("NOT_FOUND", "Business not found.", 404)
}
