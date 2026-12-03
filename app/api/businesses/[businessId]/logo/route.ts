import { ObjectId } from "mongodb"

import { handleRouteError, ok } from "@/lib/api/respond"
import { acquireAiLease } from "@/lib/api/ai-lease"
import { checkRateLimit } from "@/lib/auth/rate-limit"
import { requireUser } from "@/lib/auth/session"
import { requireBusinessAccess } from "@/lib/business/access"
import { actorOf, requireWorkspace } from "@/lib/business/http"
import { setBusinessLogo } from "@/lib/business/service"
import { providerUsageCol } from "@/lib/db/collections"
import { uploadImageToImageKit } from "@/lib/imagekit/upload"
import { readImageFile } from "@/lib/imagekit/validate-image"
import { logger } from "@/lib/logging/logger"
import { cryptoId } from "@/lib/store/id"

/**
 * The business mark is addressed by business, not by its hidden anchor project.
 * The provider file id is recorded in provider usage, never on the business
 * document — the snapshot is sent to the browser.
 */
export async function POST(request: Request, { params }: { params: Promise<{ businessId: string }> }) {
  let release: (() => Promise<void>) | undefined
  try {
    const user = await requireUser()
    await requireWorkspace(user.id, "write")
    const { businessId } = await params
    await requireBusinessAccess({ businessId, actor: actorOf(user), permission: "business.manage" })

    await checkRateLimit({ action: "image_upload", identifier: user.id, limit: 20, windowMs: 60_000 })
    const file = await readImageFile(request)
    const buffer = Buffer.from(await file.arrayBuffer())
    release = await acquireAiLease(user.id, "image_upload")

    const usage = await providerUsageCol()
    let uploaded: Awaited<ReturnType<typeof uploadImageToImageKit>>
    try {
      uploaded = await uploadImageToImageKit({
        file: buffer,
        fileName: file.name || "business-logo",
        mimeType: file.type,
        folder: `/Atai/businesses/${businessId}`,
      })
    } catch (error) {
      await usage.insertOne({
        _id: new ObjectId(),
        id: `usage_${cryptoId()}`,
        provider: "imagekit",
        operation: "business_logo_upload",
        userId: user.id,
        succeeded: false,
        metadata: { businessId },
        createdAt: Date.now(),
      })
      throw error
    }

    await usage.insertOne({
      _id: new ObjectId(),
      id: `usage_${cryptoId()}`,
      provider: "imagekit",
      operation: "business_logo_upload",
      userId: user.id,
      succeeded: true,
      metadata: { businessId },
      createdAt: Date.now(),
    })

    const business = await setBusinessLogo({
      businessId,
      actor: actorOf(user),
      logoUrl: uploaded.url,
    })

    return ok({ logoUrl: business.logoUrl ?? uploaded.url })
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
    await requireBusinessAccess({ businessId, actor: actorOf(user), permission: "business.manage" })

    await setBusinessLogo({ businessId, actor: actorOf(user), logoUrl: null })
    return ok({ logoUrl: null })
  } catch (error) {
    return handleRouteError("api.businesses.logo.delete", error)
  }
}
