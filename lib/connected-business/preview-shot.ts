import "server-only"

import { checkRateLimit } from "@/lib/auth/rate-limit"
import { sitePreviewShotsCol } from "@/lib/db/collections"
import { isFirecrawlConfigured, scrapeScreenshot } from "@/lib/integrations/firecrawl/client"
import { logger } from "@/lib/logging/logger"

/** A capture older than this is re-taken: provider image URLs are not permanent. */
const SHOT_TTL_MS = 6 * 60 * 60 * 1000

export interface PreviewShot {
  imageUrl: string
  capturedAt: number
  cached: boolean
}

/**
 * The page a preview capture targets. Always on `origin`: a recorded path is
 * root-relative to the founder's site, and a path that tries to become an
 * absolute or protocol-relative URL is collapsed back onto that site.
 */
export function previewTargetUrl(origin: string, path: string): string {
  const base = new URL(origin)
  if (base.protocol !== "http:" && base.protocol !== "https:") throw new Error("PREVIEW_ORIGIN_INVALID")
  const clean = `/${String(path || "/").replace(/^\/+/, "")}`.slice(0, 2_000)
  return new URL(clean, base.origin).toString()
}

/**
 * A screenshot of one page on the founder's own site, for the heatmap fallback
 * when the page refuses to be framed.
 *
 * The capture is free to the founder and cached per business + page, because a
 * heatmap preview is a reading aid rather than a deliverable: the price of the
 * read is already in the intake, and a founder flipping between three pages
 * should not pay three times. The rate limit still bounds provider spend.
 */
export async function previewScreenshotFor(input: {
  businessId: string
  userId: string
  origin: string
  path: string
  refresh?: boolean
}): Promise<PreviewShot | null> {
  const target = previewTargetUrl(input.origin, input.path)
  const key = `${input.businessId}:${target}`
  const now = Date.now()

  const col = await sitePreviewShotsCol().catch((e: Error) => {
    logger.warn("preview.shot", "screenshot store unavailable", { message: e.message })
    return null
  })

  if (col && !input.refresh) {
    try {
      const cached = await col.findOne({ key })
      if (cached && cached.expiresAt > now) {
        logger.info("preview.shot", "cache hit", { businessId: input.businessId })
        return { imageUrl: cached.imageUrl, capturedAt: cached.capturedAt, cached: true }
      }
    } catch (e) {
      logger.warn("preview.shot", "screenshot cache read failed", { message: (e as Error).message })
    }
  }

  if (!isFirecrawlConfigured()) return null

  await checkRateLimit({
    action: "site-preview-shot",
    identifier: `${input.userId}:${input.businessId}`,
    limit: 20,
    windowMs: 60 * 60 * 1000,
    message: "Too many preview captures. Try again in a little while.",
  })

  try {
    const result = await scrapeScreenshot(target, 25_000)
    // Firecrawl returns a hosted URL; an object with a url is accepted too, and
    // a base64 document only while it is small enough to store.
    const raw = result.data?.screenshot
    const candidate =
      typeof raw === "string" ? raw : typeof (raw as { url?: unknown } | undefined)?.url === "string" ? (raw as { url: string }).url : undefined
    const imageUrl = candidate && candidate.length <= 2_000_000 ? candidate : undefined
    if (!imageUrl) return null

    if (col) {
      try {
        await col.updateOne(
          { key },
          {
            $set: {
              key,
              businessId: input.businessId,
              imageUrl,
              capturedAt: now,
              expiresAt: now + SHOT_TTL_MS,
            },
          },
          { upsert: true },
        )
      } catch (e) {
        logger.warn("preview.shot", "screenshot cache write failed", { message: (e as Error).message })
      }
    }

    return { imageUrl, capturedAt: now, cached: false }
  } catch (e) {
    logger.warn("preview.shot", "capture failed", {
      businessId: input.businessId,
      message: (e as Error).message,
    })
    return null
  }
}
