import type { SocialPlatform } from "@/lib/types/social"
import { SOCIAL_PLATFORMS } from "@/lib/types/social"

export interface SocialPlatformDefinition {
  id: SocialPlatform
  label: string
  recommendedTextLength: number
  maxTextLength: number
  requiresMedia: boolean
  maxImages: number
  supportsTextOnly: boolean
}

export const SOCIAL_PLATFORM_DEFINITIONS: Record<SocialPlatform, SocialPlatformDefinition> = {
  linkedin: {
    id: "linkedin",
    label: "LinkedIn",
    recommendedTextLength: 1_300,
    maxTextLength: 3_000,
    requiresMedia: false,
    maxImages: 9,
    supportsTextOnly: true,
  },
  x: {
    id: "x",
    label: "X",
    recommendedTextLength: 220,
    maxTextLength: 280,
    requiresMedia: false,
    maxImages: 4,
    supportsTextOnly: true,
  },
  facebook: {
    id: "facebook",
    label: "Facebook",
    recommendedTextLength: 500,
    maxTextLength: 63_206,
    requiresMedia: false,
    maxImages: 10,
    supportsTextOnly: true,
  },
  instagram: {
    id: "instagram",
    label: "Instagram",
    recommendedTextLength: 1_200,
    maxTextLength: 2_200,
    requiresMedia: true,
    maxImages: 10,
    supportsTextOnly: false,
  },
  threads: {
    id: "threads",
    label: "Threads",
    recommendedTextLength: 400,
    maxTextLength: 500,
    requiresMedia: false,
    maxImages: 10,
    supportsTextOnly: true,
  },
  bluesky: {
    id: "bluesky",
    label: "Bluesky",
    recommendedTextLength: 250,
    maxTextLength: 300,
    requiresMedia: false,
    maxImages: 4,
    supportsTextOnly: true,
  },
  mastodon: {
    id: "mastodon",
    label: "Mastodon",
    recommendedTextLength: 400,
    maxTextLength: 500,
    requiresMedia: false,
    maxImages: 4,
    supportsTextOnly: true,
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
  const normalized = value.trim().toLowerCase()
  if (isSocialPlatform(normalized)) return normalized
  if (normalized === "twitter" || normalized === "twitter/x") return "x"
  if (normalized === "linked_in") return "linkedin"
  if (normalized === "fb") return "facebook"
  if (normalized === "ig") return "instagram"
  return null
}
