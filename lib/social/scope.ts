import type { SocialOwnerType } from "@/lib/types/social"

/**
 * Surface-neutral social scope. The adapters are the only code that knows
 * whether the owner is a business or a project.
 */
export interface SocialScope {
  ownerType: SocialOwnerType
  ownerId: string
  /** Whose plan is checked (business owner, or the project owner). */
  planOwnerId: string
  /** Whose credits are spent (acting member, or the project owner). */
  creditUserId: string
  projectId: string
  actorId: string
  returnPath: string
  projectName: string
}
