import "server-only"

import type { ClientSession } from "mongodb"

import { AppError } from "@/lib/errors"
import { businessMembersCol, businessesCol, connectedApplicationsCol } from "@/lib/db/collections"
import { cryptoId } from "@/lib/store/id"
import {
  BUSINESS_ROLES,
  type BusinessMemberDoc,
  type BusinessRole,
  type MemberScope,
  type MigrationStamp,
} from "@/lib/types/business"
import { notifyBusinessSecurityEvent } from "@/lib/notifications/business-security"
import { requireBusinessAccess } from "./access"
import type { Actor } from "./permissions"

/**
 * Business membership (ADR-8 §6, D2).
 *
 * Every operation that touches an existing business authorises itself: it takes
 * an explicit `Actor` and calls the gate before reading or writing. A route
 * check is never assumed to have happened.
 *
 * Two further rules are enforced here:
 *
 * 1. Ownership is never granted or removed by member management. `addMember`
 *    and `reactivateMember` refuse `owner`; `removeMember` refuses to remove
 *    one. `addOwner` exists only to seat the first owner of a business that has
 *    none, and only for an internal system actor.
 * 2. A removed member is never restored implicitly. Reactivation is its own
 *    call, requires an explicit role and scope, never inherits the previous
 *    scope, and records who did it.
 *
 * Removal is a status change, never a delete. The gate re-reads membership on
 * every call, so removal takes effect on the next request; any future cache
 * must key on `updatedAt` to keep that true.
 *
 * @module lib/business/members
 */

export function isBusinessRole(value: string): value is BusinessRole {
  return (BUSINESS_ROLES as readonly string[]).includes(value)
}

function memberId(): string {
  return `mem_${cryptoId()}`
}

/**
 * Seat the first owner of a business that has no members.
 *
 * This is the only path that can create an owner, and it is deliberately
 * narrow: an internal system actor, a business that exists, and zero existing
 * members. It cannot be used to grant ownership to an established business.
 */
export async function addOwner(input: {
  businessId: string
  userId: string
  actor: Actor
  now?: number
  migration?: MigrationStamp
  session?: ClientSession
}): Promise<BusinessMemberDoc> {
  if (input.actor.kind !== "system") {
    throw new AppError("BUSINESS_FORBIDDEN", "Ownership is seated only by business creation.")
  }

  const options = input.session ? { session: input.session } : undefined
  const business = await (await businessesCol()).findOne({ id: input.businessId }, options)
  if (!business) throw new AppError("BUSINESS_NOT_FOUND")

  const existing = await (await businessMembersCol()).countDocuments({ businessId: input.businessId }, options)
  if (existing > 0) {
    throw new AppError("VALIDATION", "Ownership is not changed once a business has members.")
  }

  return createMember(
    { ...input, role: "owner", scope: { kind: "all" } },
    new AppError("VALIDATION", "This business already has an owner."),
  )
}

export async function addMember(input: {
  businessId: string
  userId: string
  actor: Actor
  role: BusinessRole
  scope?: MemberScope
  invitedBy?: string
  now?: number
  migration?: MigrationStamp
  session?: ClientSession
}): Promise<BusinessMemberDoc> {
  const access = await requireBusinessAccess({
    businessId: input.businessId,
    actor: input.actor,
    permission: "members.manage",
  })

  if (!isBusinessRole(input.role)) throw new AppError("VALIDATION", "That role isn't recognised.")
  if (input.role === "owner") {
    throw new AppError("VALIDATION", "Ownership is not granted by adding a member.")
  }
  const scope = await validateScope(input.businessId, input.scope ?? { kind: "all" })
  assertScopeWithin(access.member?.scope, scope)
  const member = await createMember({ ...input, scope })
  await notifyBusinessSecurityEvent({
    businessId: input.businessId,
    actorId: input.actor.id,
    detail: `${input.userId} was added as ${input.role}.`,
  })
  return member
}

/**
 * Restore a removed member. Separate from `addMember` on purpose: an explicit
 * call, an explicit role, an explicit scope, and a record of who did it.
 */
export async function reactivateMember(input: {
  businessId: string
  userId: string
  actor: Actor
  role: BusinessRole
  scope: MemberScope
  now?: number
}): Promise<BusinessMemberDoc> {
  const access = await requireBusinessAccess({
    businessId: input.businessId,
    actor: input.actor,
    permission: "members.manage",
  })

  if (!isBusinessRole(input.role)) throw new AppError("VALIDATION", "That role isn't recognised.")
  if (input.role === "owner") {
    throw new AppError("VALIDATION", "Ownership is not granted by reactivation.")
  }
  const scope = await validateScope(input.businessId, input.scope)
  assertScopeWithin(access.member?.scope, scope)

  const col = await businessMembersCol()
  const member = await col.findOne({ businessId: input.businessId, userId: input.userId })
  if (!member || member.status !== "removed") throw new AppError("NOT_FOUND")

  const now = input.now ?? Date.now()
  await col.updateOne(
    { businessId: input.businessId, userId: input.userId },
    {
      $set: {
        status: "active",
        role: input.role,
        scope,
        reactivatedBy: input.actor.id,
        reactivatedAt: now,
        updatedAt: now,
      },
    },
  )

  const next: BusinessMemberDoc = {
    ...member,
    status: "active",
    role: input.role,
    scope,
    reactivatedBy: input.actor.id,
    reactivatedAt: now,
    updatedAt: now,
  }
  await notifyBusinessSecurityEvent({
    businessId: input.businessId,
    actorId: input.actor.id,
    detail: `${input.userId} was restored as ${input.role}.`,
  })
  return next
}

export async function removeMember(input: {
  businessId: string
  userId: string
  actor: Actor
  now?: number
}): Promise<void> {
  // Removal stays possible when a plan no longer includes team members: a
  // founder must always be able to take access away, even after a downgrade.
  await requireBusinessAccess({
    businessId: input.businessId,
    actor: input.actor,
    permission: "business.manage",
  })

  const col = await businessMembersCol()
  const member = await col.findOne({ businessId: input.businessId, userId: input.userId })
  if (!member || member.status === "removed") throw new AppError("NOT_FOUND")
  if (member.role === "owner") {
    throw new AppError("VALIDATION", "Ownership is not changed by removing a member.")
  }

  await col.updateOne(
    { businessId: input.businessId, userId: input.userId },
    { $set: { status: "removed", updatedAt: input.now ?? Date.now() } },
  )
  await notifyBusinessSecurityEvent({
    businessId: input.businessId,
    actorId: input.actor.id,
    detail: `${input.userId} was removed from the business.`,
  })
}

export async function listMembers(input: {
  businessId: string
  actor: Actor
  includeRemoved?: boolean
}): Promise<BusinessMemberDoc[]> {
  await requireBusinessAccess({
    businessId: input.businessId,
    actor: input.actor,
    permission: "members.read",
  })

  const filter: Record<string, unknown> = { businessId: input.businessId }
  if (!input.includeRemoved) filter.status = "active"
  const rows = await (await businessMembersCol()).find(filter).toArray()
  return rows.sort((a, b) => a.createdAt - b.createdAt)
}

export async function resolveMember(input: {
  businessId: string
  userId: string
  actor: Actor
}): Promise<BusinessMemberDoc | null> {
  await requireBusinessAccess({
    businessId: input.businessId,
    actor: input.actor,
    permission: "members.read",
  })
  return (await businessMembersCol()).findOne({
    businessId: input.businessId,
    userId: input.userId,
    status: "active",
  })
}

/**
 * A member may only hand out what they already hold. Without this, an admin
 * scoped to one application could grant another member the rest of the business.
 */
function assertScopeWithin(granted: MemberScope | undefined, requested: MemberScope): void {
  if (!granted || granted.kind === "all") return
  if (requested.kind === "all") {
    throw new AppError("BUSINESS_FORBIDDEN", "You can only grant applications you have access to.")
  }
  const allowed = new Set(granted.applicationIds)
  if (requested.applicationIds.some((id) => !allowed.has(id))) {
    throw new AppError("BUSINESS_FORBIDDEN", "You can only grant applications you have access to.")
  }
}

/**
 * Every application id must exist, belong to this business, and be active.
 * An id from another business is a validation error, never a silent grant.
 */
async function validateScope(businessId: string, scope: MemberScope): Promise<MemberScope> {
  if (scope.kind === "all") return scope

  const ids = [...new Set(scope.applicationIds)]
  if (ids.length === 0) throw new AppError("VALIDATION", "Choose at least one application.")
  if (ids.length !== scope.applicationIds.length) {
    throw new AppError("VALIDATION", "That application list contains duplicates.")
  }

  const found = await (await connectedApplicationsCol())
    .find({ id: { $in: ids }, businessId, archivedAt: null })
    .toArray()
  if (found.length !== ids.length) {
    throw new AppError("VALIDATION", "Every application must belong to this business and be active.")
  }
  return { kind: "applications", applicationIds: ids }
}

async function createMember(
  input: {
    businessId: string
    userId: string
    role: BusinessRole
    scope: MemberScope
    invitedBy?: string
    now?: number
    migration?: MigrationStamp
    session?: ClientSession
  },
  duplicate?: AppError,
): Promise<BusinessMemberDoc> {
  const now = input.now ?? Date.now()
  const options = input.session ? { session: input.session } : undefined
  const col = await businessMembersCol()
  const existing = await col.findOne({ businessId: input.businessId, userId: input.userId }, options)

  if (existing) {
    throw new AppError(
      "VALIDATION",
      existing.status === "removed"
        ? "This person was removed from the business. Reactivate them explicitly."
        : "That person is already a member of this business.",
    )
  }

  const member: BusinessMemberDoc = {
    id: memberId(),
    businessId: input.businessId,
    userId: input.userId,
    role: input.role,
    status: "active",
    scope: input.scope,
    createdAt: now,
    updatedAt: now,
  }
  if (input.invitedBy) member.invitedBy = input.invitedBy
  if (input.migration) member.migration = input.migration

  try {
    await col.insertOne(member, options)
  } catch (error) {
    if (isDuplicateKey(error)) {
      throw duplicate ?? new AppError("VALIDATION", "That person is already a member of this business.")
    }
    throw error
  }
  return member
}

function isDuplicateKey(error: unknown): boolean {
  return typeof error === "object" && error !== null && (error as { code?: number }).code === 11000
}
