import {
  SOCIAL_PLATFORM_DEFINITIONS,
  SOCIAL_PLATFORM_SETTINGS,
  platformLabel,
  type SocialPlatformDefinition,
} from "./platforms"
import type { SocialPlatform, SocialPlatformSettings, SocialPostMode } from "@/lib/types/social"

export const SOCIAL_SCHEDULE_MIN_MS = 5 * 60 * 1000
export const SOCIAL_SCHEDULE_MAX_MS = 365 * 24 * 60 * 60 * 1000
export const SOCIAL_MAX_MEDIA = 10

export interface SocialPostInput {
  mode: SocialPostMode
  caption: string
  platforms: SocialPlatform[]
  overrides?: Partial<Record<SocialPlatform, string>>
  settings?: Partial<Record<SocialPlatform, SocialPlatformSettings>>
  mediaUrls?: string[]
  scheduledFor?: number
  idempotencyKey?: string
}

export interface SocialValidationResult {
  ok: boolean
  /** Human-readable errors, safe to show in the composer. */
  errors: string[]
}

function mediaNoun(definition: SocialPlatformDefinition): string {
  if (definition.mediaKind === "video") return "video"
  if (definition.mediaKind === "image") return "image"
  return "image or video"
}

function isHttpsUrl(value: string): boolean {
  try {
    const url = new URL(value)
    return url.protocol === "https:" && Boolean(url.hostname)
  } catch {
    return false
  }
}

function isMediaUrl(value: string): boolean {
  return isHttpsUrl(value) || /^data:(image|video)\/[a-z0-9.+-]+(;base64)?,/i.test(value)
}

export function validateSocialPost(input: SocialPostInput, now = Date.now()): SocialValidationResult {
  const errors: string[] = []
  const caption = input.caption.trim()
  if (!caption) errors.push("Write a caption before saving or publishing.")
  if (input.platforms.length === 0) errors.push("Choose at least one platform.")

  const unique = [...new Set(input.platforms)]
  if (unique.length !== input.platforms.length) errors.push("Each platform can be selected once.")

  const mediaUrls = (input.mediaUrls ?? []).map((url) => url.trim()).filter(Boolean)
  if (mediaUrls.length > SOCIAL_MAX_MEDIA) errors.push(`Attach at most ${SOCIAL_MAX_MEDIA} media files.`)
  for (const url of mediaUrls) {
    if (!isMediaUrl(url)) errors.push("Every media URL must be a public HTTPS URL.")
  }

  for (const platform of unique) {
    const definition = SOCIAL_PLATFORM_DEFINITIONS[platform]
    if (!definition) {
      errors.push("That platform is not supported yet.")
      continue
    }
    const override = input.overrides?.[platform]?.trim()
    const text = (override || caption).trim()
    const limit = override ? definition.overrideMaxLength ?? definition.maxTextLength : definition.maxTextLength
    if (!text) errors.push(`${platformLabel(platform)} needs its own text.`)
    if (text.length > limit) {
      errors.push(`${platformLabel(platform)} allows ${limit.toLocaleString()} characters.`)
    }
    if (definition.requiresMedia && mediaUrls.length === 0) {
      errors.push(`${platformLabel(platform)} needs at least one ${mediaNoun(definition)}.`)
    }
    if (mediaUrls.length > definition.maxMedia) {
      errors.push(
        `${platformLabel(platform)} accepts at most ${definition.maxMedia} ${mediaNoun(definition)}${definition.maxMedia === 1 ? "" : " files"}.`,
      )
    }
    if (input.mode !== "draft") {
      const destination = SOCIAL_PLATFORM_SETTINGS[platform]
      const value = destination ? input.settings?.[platform]?.[destination.key]?.trim() : undefined
      if (destination && !value) {
        errors.push(`${platformLabel(platform)} needs a ${destination.label}.`)
      }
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
