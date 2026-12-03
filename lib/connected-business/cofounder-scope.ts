import "server-only"

import { AppError } from "@/lib/errors"
import { store } from "@/lib/store/store"
import { businessWorkspaceAccess } from "@/lib/business/flags"
import { userActor } from "@/lib/business/permissions"
import { resolveBusinessAnchor } from "./anchor"
import { resolveBusinessConversation } from "./cofounder"
import {
  resolveCofounderConversation,
} from "@/lib/cofounder/conversation"
import type { CofounderBusinessProfile, CofounderConversationDoc } from "@/lib/cofounder/types"
import type { CofounderScope } from "@/lib/cofounder/workspace-types"

/**
 * The one bridge between the co-founder engine and connected businesses.
 *
 * `lib/cofounder` must not import `lib/business` (enforced by
 * `lib/business/independence.test.ts`), so the business → conversation and
 * business → anchor resolution lives here, where both sides are importable.
 *
 * A business turn is authorised by membership (`growth.read`), but the anchor
 * project is what the shared engine actually reads and charges against.
 */

export type { CofounderScope }

export interface ResolvedCofounderScope {
  scope: CofounderScope
  activeProjectId?: string
  activeBusinessId?: string
  businessProfile?: CofounderBusinessProfile
  currentSurface: "build" | "business"
  conversation: CofounderConversationDoc
}

export interface CofounderScopeAccess {
  scope: CofounderScope
  activeProjectId?: string
  activeBusinessId?: string
  businessProfile?: CofounderBusinessProfile
  currentSurface: "build" | "business"
}

/**
 * Authorise a scope WITHOUT creating a conversation.
 *
 * History reads and "new chat" both need the scope's anchor, and neither may
 * leave an empty transcript behind as a side effect of asking.
 */
export async function resolveCofounderScopeAccess(
  user: { id: string },
  options: { scope?: CofounderScope } = {},
): Promise<CofounderScopeAccess> {
  const scope: CofounderScope = options.scope ?? { kind: "none" }

  if (scope.kind === "business") {
    const access = await businessWorkspaceAccess(user.id)
    if (!access.enabled) {
      throw new AppError("BUSINESS_NOT_FOUND", "We couldn't find that business.", 404)
    }
    const anchor = await resolveBusinessAnchor({
      businessId: scope.id,
      actor: userActor(user.id),
      permission: "growth.read",
    })
    return {
      scope,
      activeProjectId: anchor.projectId,
      activeBusinessId: scope.id,
      businessProfile: businessProfileOf(anchor.business),
      currentSurface: "business",
    }
  }

  if (scope.kind === "project") {
    const project = await store.getProject(scope.id)
    if (!project || project.userId !== user.id) {
      throw new AppError("NOT_FOUND", "We couldn't find that project.", 404)
    }
    return { scope, activeProjectId: project.id, currentSurface: "build" }
  }

  return { scope: { kind: "none" }, currentSurface: "build" }
}

function businessProfileOf(business: { description?: string; industry?: string }): CofounderBusinessProfile | undefined {
  const description = business.description?.trim()
  const industry = business.industry?.trim()
  if (!description && !industry) return undefined
  return {
    ...(description ? { description: description.slice(0, 280) } : {}),
    ...(industry ? { industry: industry.slice(0, 60) } : {}),
  }
}

export async function resolveCofounderScope(
  user: { id: string },
  options: { scope?: CofounderScope; conversationId?: string } = {},
): Promise<ResolvedCofounderScope> {
  const access = await resolveCofounderScopeAccess(user, options)

  if (access.scope.kind === "business" && access.activeProjectId) {
    const conversation = await resolveBusinessConversation(
      user.id,
      access.activeProjectId,
      options.conversationId,
    )
    return { ...access, conversation }
  }

  const conversation = await resolveCofounderConversation(user.id, {
    ...(options.conversationId ? { conversationId: options.conversationId } : {}),
    ...(access.activeProjectId ? { activeProjectId: access.activeProjectId } : {}),
  })
  return { ...access, conversation }
}
