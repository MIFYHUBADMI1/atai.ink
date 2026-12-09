import { z } from "zod"
import { SOCIAL_PLATFORMS } from "@/lib/types/social"

const platform = z.enum(SOCIAL_PLATFORMS)
const overrides = z.record(z.string(), z.string().max(10_000)).optional()
const platformSettings = z
  .object({
    boardName: z.string().max(200).optional(),
    subreddit: z.string().max(200).optional(),
    channelId: z.string().max(200).optional(),
  })
  .strip()
const settings = z.record(z.string(), platformSettings).optional()

export const SocialPostSchema = z
  .object({
    mode: z.enum(["draft", "schedule", "publish"]),
    caption: z.string().max(10_000),
    platforms: z.array(platform).min(1).max(SOCIAL_PLATFORMS.length),
    overrides,
    settings,
    mediaUrls: z.array(z.string().max(2_048)).max(10).optional(),
    scheduledFor: z.union([z.string(), z.number()]).optional(),
    idempotencyKey: z.string().min(8).max(200).optional(),
  })
  .strip()

export const SocialPostFromContentSchema = SocialPostSchema.extend({
  contentId: z.string().min(1).max(120),
})

export const SocialPostPatchSchema = z
  .object({
    caption: z.string().max(10_000).optional(),
    platforms: z.array(platform).min(1).max(SOCIAL_PLATFORMS.length).optional(),
    overrides,
    settings,
    mediaUrls: z.array(z.string().max(2_048)).max(10).optional(),
  })
  .strip()

export function scheduledForMs(value: string | number | undefined): number | undefined {
  if (value === undefined) return undefined
  if (typeof value === "number") return Number.isFinite(value) ? value : undefined
  const parsed = Date.parse(value)
  return Number.isFinite(parsed) ? parsed : undefined
}
