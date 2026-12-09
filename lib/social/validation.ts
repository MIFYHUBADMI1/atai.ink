import { SOCIAL_PLATFORM_DEFINITIONS, platformLabel } from "./platforms"
import type { SocialPlatform, SocialPostMode } from "@/lib/types/social"

export const SOCIAL_SCHEDULE_MIN_MS = 5 * 60 * 1000
export const SOCIAL_SCHEDULE_MAX_MS = 365 * 24 * 60 * 60 * 1000
export const SOCIAL_MAX_MEDIA = 10

export interface SocialPostInput {
  mode: SocialPostMode
  caption: string
  platforms: SocialPlatform[]
  overrides?: Partial<Record<SocialPlatform, string>>
  mediaUrls?: string[]
  scheduledFor?: number
  idempotencyKey?: string
}

export interface SocialValidationResult {
  ok: boolean
  /** Human-readable errors, safe to show in the composer. */
  errors: string[]
}

function isHttpsUrl(value: string): boolean {
  try {
    const url = new URL(value)
    return url.protocol === "https:" && Boolean(url.hostname)
  } catch {
    return false
  }
}

export function validateSocialPost(input: SocialPostInput, now = Date.now()): SocialValidationResult {
  const errors: string[] = []
  const caption = input.caption.trim()
  if (!caption) errors.push("Write a caption before saving or publishing.")
  if (input.platforms.length === 0) errors.push("Choose at least one platform.")

  const unique = [...new Set(input.platforms)]
  if (unique.length !== input.platforms.length) errors.push("Each platform can be selected once.")

  const mediaUrls = (input.mediaUrls ?? []).map((url) => url.trim()).filter(Boolean)
  if (mediaUrls.length > SOCIAL_MAX_MEDIA) errors.push(`Attach at most ${SOCIAL_MAX_MEDIA} images.`)
  for (const url of mediaUrls) {
    if (!isHttpsUrl(url)) errors.push("Every image must be a public HTTPS URL.")
  }

  for (const platform of unique) {
    const definition = SOCIAL_PLATFORM_DEFINITIONS[platform]
    if (!definition) {
      errors.push("That platform is not supported yet.")
      continue
    }
    const text = (input.overrides?.[platform] ?? caption).trim()
    if (!text) errors.push(`${platformLabel(platform)} needs its own text.`)
    if (text.length > definition.maxTextLength) {
      errors.push(`${platformLabel(platform)} allows ${definition.maxTextLength.toLocaleString()} characters.`)
    }
    if (definition.requiresMedia && mediaUrls.length === 0) {
      errors.push(`${platformLabel(platform)} needs at least one image.`)
    }
    if (mediaUrls.length > definition.maxImages) {
      errors.push(`${platformLabel(platform)} accepts at most ${definition.maxImages} images.`)
    }
  }

  if (input.mode === "schedule") {
    if (!Number.isFinite(input.scheduledFor)) {
      errors.push("Choose a date and time to schedule this post.")
    } else if ((input.scheduledFor as number) < now + SOCIAL_SCHEDULE_MIN_MS) {
      errors.push("Schedule the post at least 5 minutes ahead.")
    } else if ((input.scheduledFor as number) > now + SOCIAL_SCHEDULE_MAX_MS) {
      errors.push("Schedule the post within the next year.")
    }
  }

  return { ok: errors.length === 0, errors }
}
