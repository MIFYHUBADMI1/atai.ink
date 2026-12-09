import "server-only"

import { AppError } from "@/lib/errors"
import { businessMembersCol, businessesCol, connectedApplicationsCol } from "@/lib/db/collections"
import type { BusinessDoc, BusinessMemberDoc, BusinessRole } from "@/lib/types/business"
import {
  authorizeBusinessApplications,
  authorizeBusinessMembers,
  authorizeConnectedBusiness,
} from "@/lib/billing/entitlements/require"
import {
  type Actor,
  type Permission,
  effectivePermissionsForMember,
  isWritePermission,
} from "./permissions"

/**
 * The only authorisation entry point for a connected business.
 *
 * Routes call it and service functions call it. A route gate does not excuse a
 * missing service gate: a service can be invoked by the AI orchestrator without
 * a route ever running.
 *
 * Order is deliberate — a non-member must not learn whether the business exists,
 * so the membership check returns 404, not 403.
 *
 * @module lib/business/access
 */

export interface BusinessAccess {
  business: BusinessDoc
  /** null for a system actor: a system caller is not a member. */
  member: BusinessMemberDoc | null
  role: BusinessRole | null
  permissions: ReadonlySet<Permission>
}

export interface RequireBusinessAccessInput {
  businessId: string
  actor: Actor
  permission: Permission
  /** When present, the member's application scope is checked too. */
  applicationId?: string
  /**
   * Set only by restore. Every other write stays blocked while archived, so an
   * archived business can be read but not edited; restore is the one operation
   * that must be able to run against it.
   */
  allowArchived?: boolean
  /**
   * Set only by application restore. Every other operation treats an archived
   * application as missing, so a restore would be refused by the very check
   * that hides it. The member's scope is still enforced.
   */
  allowArchivedApplication?: boolean
}

export async function requireBusinessAccess(input: RequireBusinessAccessInput): Promise<BusinessAccess> {
  const business = await (await businessesCol()).findOne({ id: input.businessId })
  if (!business) throw new AppError("BUSINESS_NOT_FOUND")

  if (input.actor.kind === "system") {
    throw new AppError(
      "BUSINESS_FORBIDDEN",
      "A system actor holds no business-scoped permission. Internal jobs use dedicated functions.",
    )
  }

  const member = await (await businessMembersCol()).findOne({
    businessId: business.id,
    userId: input.actor.id,
    status: "active",
  })
  if (!member) throw new AppError("NOT_FOUND")

  // Plan capabilities belong to the business's owner, not to the member who
  // happens to be reading. A Starter member of a Scale founder's business is
  // inside; the founder's plan is what the business bought.
  const planDenial = await businessPlanDenial(business.ownerId, input.permission)
  if (planDenial) throw new AppError("PLAN_LIMIT", planDenial.reason, 402)

  const permissions = effectivePermissionsForMember(member)
  const isWrite = isWritePermission(input.permission)

  if (business.status === "archived" && isWrite && !input.allowArchived) {
    throw new AppError("BUSINESS_FORBIDDEN", "This business is archived. Restore it before making changes.")
  }

  if (business.status === "suspended") {
    const mayRead = member.role === "owner" || member.role === "admin"
    if (isWrite || !mayRead) throw new AppError("BUSINESS_SUSPENDED")
  }

  if (!permissions.has(input.permission)) throw new AppError("BUSINESS_FORBIDDEN")

  if (input.applicationId) {
    const application = await assertApplicationInBusiness(business.id, input.applicationId, {
      includeArchived: input.allowArchivedApplication === true,
    })
    if (member.scope.kind === "applications" && !member.scope.applicationIds.includes(application.id)) {
      throw new AppError("BUSINESS_FORBIDDEN", "Your access is limited to specific applications.")
    }
  }

  return { business, member, role: member.role, permissions }
}

async function businessPlanDenial(ownerId: string, permission: Permission) {
  const workspace = await authorizeConnectedBusiness(ownerId)
  if (workspace) return workspace
  if (permission === "apps.manage") {
    return authorizeBusinessApplications(ownerId)
  }
  if (permission === "members.manage") {
    return authorizeBusinessMembers(ownerId)
  }
  return null
}

async function assertApplicationInBusiness(
  businessId: string,
  applicationId: string,
  options: { includeArchived?: boolean } = {},
) {
  const application = await (await connectedApplicationsCol()).findOne({
    id: applicationId,
    businessId,
    ...(options.includeArchived ? {} : { archivedAt: null }),
  })
  // Another business's application and an archived one are both "not found":
  // the caller has no business knowing which.
  if (!application) throw new AppError("NOT_FOUND")
  return application
}
