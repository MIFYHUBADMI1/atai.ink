import { findMediaUrl } from "./media-url"

export interface StudioSocialContent {
  kind?: string
  title: string
  body: string
  brief: { brief?: string }
  media?: {
    kind: "image" | "audio" | "video"
    dataUrl?: string
    providerOutput?: unknown
    notPersisted?: boolean
  }
}

/** The caption a Studio creation should start with when it is sent to social. */
export function socialCaptionForContent(content: StudioSocialContent): string {
  const caption =
    content.kind === "image" || content.kind === "video"
      ? content.brief.brief?.trim() || content.title.trim() || content.body.trim()
      : content.body.trim() || content.brief.brief?.trim() || content.title.trim()
  return caption.slice(0, 10_000)
}

/**
 * Media attached to a Studio creation. Images are stored inline, so the server
 * includes them for upload; the browser only receives public video URLs.
 */
export function socialMediaUrlsForContent(
  content: StudioSocialContent,
  options: { includeDataUrls?: boolean } = {},
): string[] {
  const media = content.media
  if (!media) return []
  if (media.kind === "image" && media.dataUrl && options.includeDataUrls !== false) return [media.dataUrl]
  if (media.kind === "video") {
    const url = findMediaUrl(media.providerOutput)
    return url && /^https:\/\//i.test(url) ? [url] : []
  }
  return []
}
