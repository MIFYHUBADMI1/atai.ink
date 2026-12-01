import "server-only"

import { fail, handleRouteError, ok } from "@/lib/api/respond"
import { requireUser } from "@/lib/auth/session"
import { actorOf, requireWorkspace } from "@/lib/business/http"
import { resolveBusinessAnchorProject } from "@/lib/connected-business/anchor"
import { previewScreenshotFor } from "@/lib/connected-business/preview-shot"
import { auditableSiteUrl, previewSiteUrl } from "@/lib/connected-business/site-url"

export const maxDuration = 60

/**
 * A screenshot of one page, for the click heatmap when the page refuses to be
 * framed. The address is always the one Atai may audit (the proved hostname or
 * the successful deployment), never a URL supplied by the browser.
 */
export async function GET(request: Request, { params }: { params: Promise<{ businessId: string }> }) {
  try {
    const user = await requireUser()
    await requireWorkspace(user.id, "read")
    const { businessId } = await params
    const { project } = await resolveBusinessAnchorProject({
      businessId,
      actor: actorOf(user),
      permission: "growth.read",
    })

    const site = await auditableSiteUrl(project, businessId)
    if (!site) return fail("NOT_VERIFIED", "Prove your domain before previewing a page.", 409)

    const url = new URL(request.url)
    const shot = await previewScreenshotFor({
      businessId,
      userId: user.id,
      origin: previewSiteUrl(site, project.intake?.website?.url ?? project.sourceUrl ?? null),
      path: url.searchParams.get("path") ?? "/",
      refresh: url.searchParams.get("refresh") === "1",
    })

    if (!shot) return fail("PREVIEW_UNAVAILABLE", "We could not capture this page.", 502)
    return ok(shot)
  } catch (e) {
    if (e instanceof Error && /NOT_FOUND|BUSINESS_NOT_FOUND/.test(e.message)) {
      return fail("NOT_FOUND", "We couldn't find this business.", 404)
    }
    return handleRouteError("api.businesses.site-preview", e)
  }
}
