import { handleRouteError, ok } from "@/lib/api/respond"
import { acquireAiLease } from "@/lib/api/ai-lease"
import { checkRateLimit } from "@/lib/auth/rate-limit"
import { requireUser } from "@/lib/auth/session"
import { actorOf, requireWorkspace } from "@/lib/business/http"
import { clearBusinessLogo, setBusinessLogo } from "@/lib/business/service"
import { uploadImageToImageKit } from "@/lib/imagekit/upload"
import { readImageFile } from "@/lib/imagekit/validate-image"
import { logger } from "@/lib/logging/logger"

/**
 * The business mark is addressed by business, not by its hidden anchor project.
 * Membership is checked here; `business.manage` is checked by the service.
 */
export async function POST(request: Request, { params }: { params: Promise<{ businessId: string }> }) {
  let release: (() => Promise<void>) | undefined
  try {
    const user = await requireUser()
    await requireWorkspace(user.id, "write")
    const { businessId } = await params

    await checkRateLimit({ action: "image_upload", identifier: user.id, limit: 20, windowMs: 60_000 })
    const file = await readImageFile(request)
    const buffer = Buffer.from(await file.arrayBuffer())
    release = await acquireAiLease(user.id, "image_upload")

    const uploaded = await uploadImageToImageKit({
      file: buffer,
      fileName: file.name || "business-logo",
      mimeType: file.type,
      folder: `/Atai/businesses/${businessId}/logo`,
    })

    const business = await setBusinessLogo({
      businessId,
      actor: actorOf(user),
      logo: {
        url: uploaded.url,
        fileId: uploaded.fileId,
        filePath: uploaded.filePath,
        width: uploaded.width,
        height: uploaded.height,
        mimeType: file.type,
        size: buffer.byteLength,
      },
    })

    return ok({ business })
  } catch (error) {
    return handleRouteError("api.businesses.logo.post", error)
  } finally {
    try {
      await release?.()
    } catch {
      logger.warn("image.upload", "Lease cleanup failed; expiry will recover the slot")
    }
  }
}

export async function DELETE(_request: Request, { params }: { params: Promise<{ businessId: string }> }) {
  try {
    const user = await requireUser()
    await requireWorkspace(user.id, "write")
    const { businessId } = await params

    const business = await clearBusinessLogo({ businessId, actor: actorOf(user) })
    return ok({ business })
  } catch (error) {
    return handleRouteError("api.businesses.logo.delete", error)
  }
}
