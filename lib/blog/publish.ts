import "server-only"

import { setArticleStatus } from "@/lib/blog/store"
import { submitToIndexNow } from "@/lib/blog/indexnow"
import { announceArticle, type AnnouncementResult } from "@/lib/blog/newsletter"
import { logger } from "@/lib/logging/logger"

export interface PublishOutcome {
  indexing: Awaited<ReturnType<typeof submitToIndexNow>> | undefined
  announcement: AnnouncementResult
}

/**
 * The one publish path.
 *
 * The admin status route and the contribution review queue both go through
 * here, so a founder's approved post gets exactly what an admin-written post
 * gets: the status flip, the IndexNow ping and the newsletter announcement.
 * Both side effects are best-effort — a publish is never blocked by mail or by
 * a search engine, and the caller is told what actually happened.
 */
export async function publishArticle(articleId: string, adminId: string) {
  const article = await setArticleStatus(articleId, "publish", adminId)
  const indexing = await submitToIndexNow([`/blog/${article.slug}`]).catch(() => undefined)
  const announcement = await announceArticle(article, { trigger: "publish", adminId }).catch((error) => {
    logger.error("blog.publish", "newsletter announcement failed", {
      message: error instanceof Error ? error.message : String(error),
    })
    return {
      status: "failed",
      recipients: 0,
      sentCount: 0,
      failedCount: 0,
      skippedCount: 0,
      reason: "The announcement could not be prepared.",
    } satisfies AnnouncementResult
  })
  return { article, indexing, announcement }
}
