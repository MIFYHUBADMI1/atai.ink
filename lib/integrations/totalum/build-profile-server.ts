import "server-only"
import { resolveEntitlements } from "@/lib/billing/entitlements/service"
import { logger } from "@/lib/logging/logger"
import {
  buildProfileFromEntitlement,
  fallbackBuildProfile,
  type TotalumBuildKind,
  type TotalumBuildProfile,
} from "./build-profile"

/**
 * Resolve the Totalum profile for one account. A failed entitlement read is a
 * refusal to grant priority, never a silent upgrade: the fallback keeps the
 * work-kind tier (normal for a build, cheap for an edit) and the default engine.
 */
export async function totalumBuildProfileForUser(
  userId: string,
  kind: TotalumBuildKind,
): Promise<TotalumBuildProfile> {
  try {
    const set = await resolveEntitlements(userId)
    return buildProfileFromEntitlement(set, kind)
  } catch (error) {
    logger.warn("totalum.build-profile", "entitlement lookup failed; using the fallback profile", {
      userId,
      kind,
      message: (error as Error).message,
    })
    return fallbackBuildProfile(kind)
  }
}
