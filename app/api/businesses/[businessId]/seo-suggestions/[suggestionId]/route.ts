import "server-only"

import { fail, handleRouteError, ok } from "@/lib/api/respond"
import { requireUser } from "@/lib/auth/session"
import { actorOf, requireWorkspace } from "@/lib/business/http"
import { resolveBusinessAnchor } from "@/lib/connected-business/anchor"
import { getSeoSuggestion } from "@/lib/connected-business/seo-suggestions"

export const runtime = "nodejs"

function fileNameFor(id: string): string {
  return `atai-suggestion-${id}.md`
}

export async function GET(
  req: Request,
  { params }: { params: Promise<{ businessId: string; suggestionId: string }> },
) {
  try {
    const user = await requireUser()
    await requireWorkspace(user.id, "read")
    const { businessId, suggestionId } = await params
    await resolveBusinessAnchor({ businessId, actor: actorOf(user), permission: "growth.read" })

    const suggestion = await getSeoSuggestion(businessId, suggestionId)
    if (!suggestion) return fail("NOT_FOUND", "We couldn't find that suggestion file.", 404)

    if (new URL(req.url).searchParams.get("format") === "markdown") {
      if (suggestion.status !== "completed" || !suggestion.content) {
        return fail("VALIDATION", "This suggestion file is not ready yet.", 409)
      }
      return new Response(suggestion.content, {
        headers: {
          "content-type": "text/markdown; charset=utf-8",
          "content-disposition": `attachment; filename="${fileNameFor(suggestion.id)}"`,
          "cache-control": "private, no-store",
        },
      })
    }

    return ok({ suggestion })
  } catch (error) {
    return handleRouteError("api.businesses.seoSuggestions.detail", error)
  }
}
