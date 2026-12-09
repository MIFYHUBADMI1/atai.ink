import type { SocialAccountChannel, SocialPlatform } from "@/lib/types/social"
import { SOCIAL_PLATFORMS } from "@/lib/types/social"

export type SocialMediaKind = "image" | "video" | "either"

export interface SocialPlatformDefinition {
  id: SocialPlatform
  label: string
  recommendedTextLength: number
  /** Caption limit. On YouTube and Pinterest this is the description limit. */
  maxTextLength: number
  /** Per-platform override limit when it differs from the caption limit. */
  overrideMaxLength?: number
  /** What the per-platform override is called, when it is not plain text. */
  textLabel?: string
  requiresMedia: boolean
  mediaKind: SocialMediaKind
  maxMedia: number
  supportsTextOnly: boolean
}

export const SOCIAL_PLATFORM_DEFINITIONS: Record<SocialPlatform, SocialPlatformDefinition> = {
  linkedin: {
    id: "linkedin",
    label: "LinkedIn",
    recommendedTextLength: 1_300,
    maxTextLength: 3_000,
    requiresMedia: false,
    mediaKind: "either",
    maxMedia: 9,
    supportsTextOnly: true,
  },
  x: {
    id: "x",
    label: "X",
    recommendedTextLength: 220,
    maxTextLength: 280,
    requiresMedia: false,
    mediaKind: "either",
    maxMedia: 4,
    supportsTextOnly: true,
  },
  facebook: {
    id: "facebook",
    label: "Facebook",
    recommendedTextLength: 500,
    maxTextLength: 63_206,
    requiresMedia: false,
    mediaKind: "either",
    maxMedia: 10,
    supportsTextOnly: true,
  },
  instagram: {
    id: "instagram",
    label: "Instagram",
    recommendedTextLength: 1_200,
    maxTextLength: 2_200,
    requiresMedia: true,
    mediaKind: "either",
    maxMedia: 10,
    supportsTextOnly: false,
  },
  youtube: {
    id: "youtube",
    label: "YouTube",
    recommendedTextLength: 80,
    maxTextLength: 5_000,
    overrideMaxLength: 100,
    textLabel: "title",
    requiresMedia: true,
    mediaKind: "video",
    maxMedia: 1,
    supportsTextOnly: false,
  },
  tiktok: {
    id: "tiktok",
    label: "TikTok",
    recommendedTextLength: 2_200,
    maxTextLength: 2_200,
    requiresMedia: true,
    mediaKind: "video",
    maxMedia: 1,
    supportsTextOnly: false,
  },
  threads: {
    id: "threads",
    label: "Threads",
    recommendedTextLength: 400,
    maxTextLength: 500,
    requiresMedia: false,
    mediaKind: "either",
    maxMedia: 10,
    supportsTextOnly: true,
  },
  pinterest: {
    id: "pinterest",
    label: "Pinterest",
    recommendedTextLength: 500,
    maxTextLength: 800,
    overrideMaxLength: 100,
    textLabel: "title",
    requiresMedia: true,
    mediaKind: "either",
    maxMedia: 5,
    supportsTextOnly: false,
  },
  reddit: {
    id: "reddit",
    label: "Reddit",
    recommendedTextLength: 300,
    maxTextLength: 40_000,
    overrideMaxLength: 300,
    textLabel: "title",
    requiresMedia: false,
    mediaKind: "either",
    maxMedia: 1,
    supportsTextOnly: true,
  },
  discord: {
    id: "discord",
    label: "Discord",
    recommendedTextLength: 1_500,
    maxTextLength: 2_000,
    requiresMedia: false,
    mediaKind: "either",
    maxMedia: 10,
    supportsTextOnly: true,
  },
  slack: {
    id: "slack",
    label: "Slack",
    recommendedTextLength: 1_500,
    maxTextLength: 30_000,
    requiresMedia: false,
    mediaKind: "either",
    maxMedia: 4,
    supportsTextOnly: true,
  },
  bluesky: {
    id: "bluesky",
    label: "Bluesky",
    recommendedTextLength: 250,
    maxTextLength: 300,
    requiresMedia: false,
    mediaKind: "either",
    maxMedia: 4,
    supportsTextOnly: true,
  },
  mastodon: {
    id: "mastodon",
    label: "Mastodon",
    recommendedTextLength: 400,
    maxTextLength: 500,
    requiresMedia: false,
    mediaKind: "either",
    maxMedia: 4,
    supportsTextOnly: true,
  },
  google_business: {
    id: "google_business",
    label: "Google Business",
    recommendedTextLength: 1_500,
    maxTextLength: 1_500,
    requiresMedia: false,
    mediaKind: "either",
    maxMedia: 1,
    supportsTextOnly: true,
  },
  snapchat: {
    id: "snapchat",
    label: "Snapchat",
    recommendedTextLength: 160,
    maxTextLength: 160,
    requiresMedia: true,
    mediaKind: "either",
    maxMedia: 1,
    supportsTextOnly: false,
  },
}

export type SocialPlatformSettingKey = "boardName" | "subreddit" | "channelId"

export interface SocialPlatformSettingDefinition {
  key: SocialPlatformSettingKey
  label: string
  placeholder: string
  fromChannel: (channel: SocialAccountChannel) => string | undefined
}

/** Platforms that need a destination chosen before a post can be published. */
export const SOCIAL_PLATFORM_SETTINGS: Partial<Record<SocialPlatform, SocialPlatformSettingDefinition>> = {
  pinterest: {
    key: "boardName",
    label: "Pinterest board",
    placeholder: "Board name",
    fromChannel: (channel) => channel.name || channel.username,
  },
  reddit: {
    key: "subreddit",
    label: "Subreddit",
    placeholder: "r/…",
    fromChannel: (channel) => channel.name || channel.address,
  },
  discord: {
    key: "channelId",
    label: "Discord channel",
    placeholder: "Channel ID",
    fromChannel: (channel) => channel.id,
  },
  slack: {
    key: "channelId",
    label: "Slack channel",
    placeholder: "Channel ID",
    fromChannel: (channel) => channel.id,
  },
}

export function isSocialPlatform(value: unknown): value is SocialPlatform {
  return typeof value === "string" && (SOCIAL_PLATFORMS as readonly string[]).includes(value)
}

export function platformLabel(platform: SocialPlatform): string {
  return SOCIAL_PLATFORM_DEFINITIONS[platform].label
}

/** The provider's enum value. `x` is `TWITTER` on bundle.social. */
export function providerPlatform(platform: SocialPlatform): string {
  return platform === "x" ? "TWITTER" : platform.toUpperCase()
}

/** Provider names differ by case and by legacy network names. */
export function normalizeSocialPlatform(value: unknown): SocialPlatform | null {
  if (typeof value !== "string") return null
  const normalized = value.trim().toLowerCase().replace(/[\s-]+/g, "_")
  if (isSocialPlatform(normalized)) return normalized
  if (normalized === "twitter" || normalized === "twitter/x") return "x"
  if (normalized === "linked_in") return "linkedin"
  if (normalized === "fb") return "facebook"
  if (normalized === "ig") return "instagram"
  if (normalized === "yt" || normalized === "you_tube") return "youtube"
  if (normalized === "tik_tok") return "tiktok"
  if (normalized === "google_business_profile" || normalized === "googlebusiness" || normalized === "gbp") {
    return "google_business"
  }
  if (normalized === "snap") return "snapchat"
  return null
}
