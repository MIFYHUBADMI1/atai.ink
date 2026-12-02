import "server-only"

import { z } from "zod"

import { fail, handleRouteError, ok } from "@/lib/api/respond"
import { checkRateLimit } from "@/lib/auth/rate-limit"
import { requireUser } from "@/lib/auth/session"
import { resolveCofounderScopeAccess } from "@/lib/connected-business/cofounder-scope"
import { createCofounderConversation, listCofounderConversations } from "@/lib/cofounder/conversation"
import type { CofounderScope } from "@/lib/cofounder/workspace-types"

export const runtime = "nodejs"

const ScopeKind = z.enum(["none", "project", "business"])

const BodySchema = z
  .object({
    scope: ScopeKind.default("none"),
    scopeId: z.string().min(1).max(80).optional(),
    /** The floating panel also lists the workspace-wide thread. */
    includeGlobal: z.boolean().optional(),
  })
  .strip()

function scopeOf(kind: z.infer<typeof ScopeKind>, id?: string): CofounderScope {
  if (kind === "none") return { kind: "none" }
  if (!id) return { kind: "none" }
  return { kind, id }
}

/**
 * GET /api/cofounder/conversations?scope=project&scopeId=… — the chats this
 * founder can reopen in one scope, newest first.
 *
 * The scope is authorised the same way a turn is (`resolveCofounderScopeAccess`),
 * so a project that is not yours and a business you are not a member of answer
 * the same 404 a missing page does. A row that belongs to another account is
 * never listed: the store filters by the signed-in user.
 */
export async function GET(req: Request) {
  try {
    const user = await requireUser()
    await checkRateLimit({
      action: "cofounder_conversation_read",
      identifier: user.id,
      limit: 120,
      windowMs: 60 * 1000,
    })

    const url = new URL(req.url)
    const parsed = BodySchema.safeParse({
      scope: url.searchParams.get("scope") ?? "none",
      ...(url.searchParams.get("scopeId") ? { scopeId: url.searchParams.get("scopeId") } : {}),
      includeGlobal: url.searchParams.get("includeGlobal") === "1",
    })
    if (!parsed.success) return fail("VALIDATION", "That conversation scope didn't look right.", 422)

    const access = await resolveCofounderScopeAccess(user, { scope: scopeOf(parsed.data.scope, parsed.data.scopeId) })
    const conversations = await listCofounderConversations(user.id, {
      activeProjectId: access.activeProjectId ?? null,
      includeGlobal: parsed.data.includeGlobal === true,
    })
    return ok({ conversations, scope: access.scope })
  } catch (error) {
    return handleRouteError("api.cofounder.conversations.get", error)
  }
}

/** POST — start a new chat in a scope, so the next turn has an id to attach to. */
export async function POST(req: Request) {
  try {
    const user = await requireUser()
    await checkRateLimit({
      action: "cofounder_conversation_write",
      identifier: user.id,
      limit: 30,
      windowMs: 60 * 1000,
    })

    const parsed = BodySchema.safeParse(await req.json().catch(() => ({})))
    if (!parsed.success) return fail("VALIDATION", "That conversation scope didn't look right.", 422)

    const access = await resolveCofounderScopeAccess(user, { scope: scopeOf(parsed.data.scope, parsed.data.scopeId) })
    const conversation = await createCofounderConversation(user.id, access.activeProjectId)
    return ok({ conversation })
  } catch (error) {
    return handleRouteError("api.cofounder.conversations.post", error)
  }
}
