import type { ProviderPostData } from "./bundle/client"
import type { SocialPlatform } from "@/lib/types/social"
import type { SocialPostInput } from "./validation"

export function titleFromCaption(caption: string): string {
  const first = caption.trim().split(/\r?\n/)[0] ?? ""
  return (first || "Social post").slice(0, 100)
}

export function normalizeSubreddit(value: string): string {
  const trimmed = value.trim().replace(/^\/+/, "")
  if (!trimmed) return ""
  return trimmed.startsWith("r/") ? trimmed : `r/${trimmed}`
}

export function buildProviderPostData(
  input: SocialPostInput,
  uploadIds: string[],
): Partial<Record<SocialPlatform, ProviderPostData>> {
  const data: Partial<Record<SocialPlatform, ProviderPostData>> = {}
  const caption = input.caption.trim()
  const uploads = uploadIds.length > 0 ? { uploadIds } : {}
  const settings = input.settings ?? {}

  for (const platform of input.platforms) {
    const override = input.overrides?.[platform]?.trim()
    const text = (override || caption).trim()
    const title = override || titleFromCaption(caption)
    switch (platform) {
      case "youtube":
        data.youtube = {
          type: "VIDEO",
          text: title.slice(0, 100),
          description: caption,
          privacy: "PUBLIC",
          ...uploads,
        }
        break
      case "tiktok":
        data.tiktok = { type: "VIDEO", text, privacy: "PUBLIC_TO_EVERYONE", ...uploads }
        break
      case "pinterest":
        data.pinterest = {
          boardName: settings.pinterest?.boardName?.trim() ?? "",
          text: title.slice(0, 100),
          description: caption,
          ...uploads,
        }
        break
      case "reddit":
        data.reddit = {
          sr: normalizeSubreddit(settings.reddit?.subreddit ?? ""),
          text: title.slice(0, 300),
          description: caption,
          ...uploads,
        }
        break
      case "discord":
        data.discord = { channelId: settings.discord?.channelId?.trim() ?? "", text, ...uploads }
        break
      case "slack":
        data.slack = { channelId: settings.slack?.channelId?.trim() ?? "", text, ...uploads }
        break
      case "google_business":
        data.google_business = { text, topicType: "STANDARD", ...uploads }
        break
      case "snapchat":
        data.snapchat = { type: "STORY", text, ...uploads }
        break
      default:
        data[platform] = { text, ...uploads }
    }
  }
  return data
}
