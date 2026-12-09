import "server-only"

import { resolveBusinessAnchorProject } from "@/lib/connected-business/anchor"
import type { Actor, Permission } from "@/lib/business/permissions"
import type { SocialScope } from "@/lib/social/scope"

export async function resolveBusinessSocialScope(input: {
  businessId: string
  actor: Actor
  permission: Permission
}): Promise<SocialScope> {
  const { project, ownerId } = await resolveBusinessAnchorProject(input)
  return {
    ownerType: "business",
    ownerId: input.businessId,
    planOwnerId: ownerId,
    creditUserId: input.actor.id,
    projectId: project.id,
    actorId: input.actor.id,
    returnPath: `/business/${input.businessId}/social`,
    projectName: project.name,
  }
}
