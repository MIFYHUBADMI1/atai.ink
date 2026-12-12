import "server-only"

import { cache } from "react"
import { notFound, redirect } from "next/navigation"

import { getCurrentUser } from "@/lib/auth/session"
import { requireBusinessAccess } from "@/lib/business/access"
import { userActor, type Actor, type Permission } from "@/lib/business/permissions"
import { AppError } from "@/lib/errors"
import { store } from "@/lib/store/store"
import type { BusinessDoc } from "@/lib/types/business"
import type { MirrorProject } from "@/lib/types/project"
import { resolveBusinessAnchor, type BusinessAnchor } from "./anchor"
import { withoutMongoId } from "./client-docs"

/**
 * The one preamble every business page shares: session, surface, permission,
 * anchor and the anchor project. A page that skips it skips the gate, so the
 * authorisation-coverage rule is easier to keep when there is one helper.
 */
export interface BusinessPageContext {
  user: NonNullable<Awaited<ReturnType<typeof getCurrentUser>>>
  actor: Actor
  business: BusinessDoc
  anchor: BusinessAnchor | null
  project: MirrorProject | null
}

/**
 * The shell and the summary header render these fields as text and an image
 * source. A stored object in any of them is a render failure, so the page
 * boundary coerces them once instead of trusting every writer.
 */
function withBusinessDisplay(doc: BusinessDoc): BusinessDoc {
  return {
    ...doc,
    name: typeof doc.name === "string" && doc.name.trim() ? doc.name : "Untitled business",
    ...(typeof doc.logoUrl === "string" ? { logoUrl: doc.logoUrl } : { logoUrl: undefined }),
    ...(typeof doc.description === "string" ? { description: doc.description } : { description: undefined }),
    ...(typeof doc.industry === "string" ? { industry: doc.industry } : { industry: undefined }),
  }
}

export const businessPageContext = cache(async function businessPageContext(
  businessId: string,
  permission: Permission = "business.read",
): Promise<BusinessPageContext> {
  const user = await getCurrentUser()
  if (!user) redirect("/login")

  const actor = userActor(user.id)

  let business: BusinessDoc
  try {
    const access = await requireBusinessAccess({ businessId, actor, permission })
    // Pages hand this document to Client Components (BusinessWorkspace). The
    // Mongo `_id` is an ObjectId and cannot cross that boundary.
    business = withBusinessDisplay(withoutMongoId(access.business))
  } catch (error) {
    if (error instanceof AppError && (error.code === "NOT_FOUND" || error.code === "BUSINESS_NOT_FOUND")) {
      notFound()
    }
    // A member without this permission, or a suspended business, is not a
    // missing page. Let the segment error boundary explain it instead of
    // pretending the business does not exist.
    throw error
  }

  // Only "this business has no anchor yet" is a normal state. Anything else —
  // a database failure, a permission change — must surface, not silently render
  // as an unconnected business.
  let anchor: BusinessAnchor | null = null
  try {
    anchor = await resolveBusinessAnchor({ businessId, actor, permission })
  } catch (error) {
    if (error instanceof AppError && error.code === "BUSINESS_NOT_MIGRATED") anchor = null
    else throw error
  }

  const project = anchor ? await store.getProject(anchor.projectId) : null
  return { user, actor, business, anchor, project }
})
