import "server-only"

import { logger } from "@/lib/logging/logger"
import { resolveEntitlements } from "@/lib/billing/entitlements/service"
import type { EntitlementSet } from "@/lib/billing/entitlements/types"

export type LessonLibraryTier = "selected" | "full"

export interface LessonLibraryAccess {
  tier: LessonLibraryTier
  /** Full plans may read operator-published lessons and learning paths. */
  full: boolean
  /** The store filter consumed by lessonsForStage / allLibraryLessons. */
  includeCurated: boolean
}

export function lessonLibraryAccessFromEntitlement(
  set: Pick<EntitlementSet, "education"> | null | undefined,
): LessonLibraryAccess {
  const tier: LessonLibraryTier = set?.education.lessons === "full" ? "full" : "selected"
  return { tier, full: tier === "full", includeCurated: tier === "full" }
}

/**
 * Resolve the lesson-library scope for a founder. Signed-out visitors and a
 * failed entitlement read get the core curriculum only — never the full
 * operator-published library.
 */
export async function lessonLibraryAccessForUser(
  userId?: string | null,
): Promise<LessonLibraryAccess> {
  if (!userId) return lessonLibraryAccessFromEntitlement(null)
  try {
    return lessonLibraryAccessFromEntitlement(await resolveEntitlements(userId))
  } catch (error) {
    logger.warn("lessons.access", "Plan read failed; limiting to the core library", {
      userId,
      error: error instanceof Error ? error.message : String(error),
    })
    return lessonLibraryAccessFromEntitlement(null)
  }
}
