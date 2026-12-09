import "server-only"

import { AppError } from "@/lib/errors"
import { authorizeKnowledgeBase, entitlementDenial } from "@/lib/billing/entitlements/require"
import type { Actor, Permission } from "@/lib/business/permissions"
import type { BusinessDoc } from "@/lib/types/business"
import type { MirrorProject } from "@/lib/types/project"
import { store } from "@/lib/store/store"
import { resolveBusinessAnchor } from "../anchor"

/**
 * The one knowledge-base gate.
 *
 * Membership authorises the actor; the business owner's plan authorises the
 * feature. Both are required before a document, chunk or embedding is read or
 * written. The owner pays for the plan, so a read-only teammate cannot be
 * blocked by their own plan.
 *
 * @module lib/connected-business/knowledge/access
 */

export interface KnowledgeAccess {
  business: BusinessDoc
  project: MirrorProject
  ownerId: string
}

export async function requireKnowledgeAccess(input: {
  businessId: string
  actor: Actor
  permission: Permission
}): Promise<KnowledgeAccess> {
  const anchor = await resolveBusinessAnchor({
    businessId: input.businessId,
    actor: input.actor,
    permission: input.permission,
  })
  const project = await store.getProject(anchor.projectId)
  if (!project) {
    throw new AppError("BUSINESS_NOT_MIGRATED", "This business has no connected site yet.", 404)
  }
  const ownerId = project.userId || anchor.business.ownerId
  const denial = entitlementDenial(await authorizeKnowledgeBase(ownerId))
  if (denial) {
    if (denial.code === "KNOWLEDGE_BASE_NOT_LAUNCHED") {
      throw new AppError("KNOWLEDGE_BASE_NOT_LAUNCHED", denial.message, 403)
    }
    throw new AppError("KNOWLEDGE_BASE_UNAVAILABLE", denial.message, 402)
  }
  return { business: anchor.business, project, ownerId }
}
