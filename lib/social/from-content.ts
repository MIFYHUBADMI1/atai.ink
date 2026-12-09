import "server-only"

import { getMarketContent } from "@/lib/marketing/studio/market-service"
import { socialCaptionForContent, socialMediaUrlsForContent } from "@/lib/marketing/studio/social-content"
import type { SocialScope } from "./scope"
import { createSocialPost } from "./service"
import type { SocialPostInput } from "./validation"

/** Publish a Marketing Studio creation, attaching its media on the server. */
export async function createSocialPostFromContent(
  scope: SocialScope,
  input: Omit<SocialPostInput, "caption" | "mediaUrls"> & {
    contentId: string
    caption: string
    mediaUrls?: string[]
  },
) {
  const content = await getMarketContent(scope.projectId, input.contentId)
  if (!content) return null

  const caption = input.caption.trim() || socialCaptionForContent(content)
  const mediaUrls =
    input.mediaUrls?.length
      ? input.mediaUrls
      : socialMediaUrlsForContent(content, { includeDataUrls: input.mode !== "draft" })

  return createSocialPost(scope, {
    mode: input.mode,
    caption,
    platforms: input.platforms,
    overrides: input.overrides,
    settings: input.settings,
    mediaUrls,
    scheduledFor: input.scheduledFor,
    idempotencyKey: input.idempotencyKey,
  })
}
