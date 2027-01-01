/**
 * Landing-page product showcase: the screenshots on `/`, and the demo videos an
 * administrator can put in their place.
 *
 * The slot catalog is code (this module) because a slot is a position in the
 * page markup. Only the video each slot may show is admin data, stored on
 * `site_settings.landingShowcase` and edited at `/admin`.
 *
 * Two rules keep a half-filled setting safe:
 *
 *   - A slot the admin did not configure falls back to its screenshot.
 *   - `videos` is only the effective mode while at least one slot has an active
 *     video, so the default can be set before the first video exists.
 *
 * @module lib/landing/showcase
 */

import { youTubeThumbnailUrl, youTubeVideoId } from "@/lib/resources/media"

export type LandingShowcaseMode = "images" | "videos"

export interface LandingShowcaseSlot {
  /** Stable slot id; also the stored item's `sectionSlot`. */
  id: string
  label: string
  imageUrl: string
  alt: string
  width: number
  height: number
}

export const LANDING_SHOWCASE_SLOTS: readonly LandingShowcaseSlot[] = [
  {
    id: "hero-primary",
    label: "Hero — front window",
    imageUrl: "/landing-images/atai-project-workspace.png",
    alt: "Atai workspace with business overview, AI co-founder, and the live product on desktop and mobile",
    width: 1536,
    height: 1024,
  },
  {
    id: "hero-secondary",
    label: "Hero — back window",
    imageUrl: "/landing-images/atai-workspace.png",
    alt: "Atai founder workspace with overview, team, and AI collaboration",
    width: 1672,
    height: 941,
  },
  {
    id: "section-plan",
    label: "Plan section",
    imageUrl: "/landing-images/atai-workspace.png",
    alt: "Atai workspace showing founder overview, team activity, and AI collaboration",
    width: 1672,
    height: 941,
  },
  {
    id: "section-build",
    label: "Build section",
    imageUrl: "/landing-images/atai-product.png",
    alt: "Atai application editor showing pages, content, and live product analytics",
    width: 1671,
    height: 941,
  },
  {
    id: "section-operate",
    label: "Run & grow section",
    imageUrl: "/landing-images/atai-growth.png",
    alt: "Atai business operations view with analytics, payments, team, and deployment",
    width: 1672,
    height: 941,
  },
] as const

export interface LandingShowcaseItem {
  id: string
  /** The `LANDING_SHOWCASE_SLOTS` id this item fills. */
  sectionSlot: string
  label: string
  imageUrl: string
  videoUrl?: string
  isActive: boolean
}

export interface LandingShowcase {
  defaultMode: LandingShowcaseMode
  items: LandingShowcaseItem[]
}

const MAX_URL_LENGTH = 500

function slotFor(slotId: string) {
  return LANDING_SHOWCASE_SLOTS.find((slot) => slot.id === slotId) ?? null
}

function usableVideoUrl(value: unknown): string | null {
  if (typeof value !== "string") return null
  const trimmed = value.trim()
  if (!trimmed || trimmed.length > MAX_URL_LENGTH) return null
  try {
    const url = new URL(trimmed)
    if (url.protocol !== "https:" || url.username || url.password) return null
    return url.toString()
  } catch {
    return null
  }
}

/** Every slot present, in catalog order, with no video configured. */
export function defaultLandingShowcase(): LandingShowcase {
  return {
    defaultMode: "images",
    items: LANDING_SHOWCASE_SLOTS.map((slot) => ({
      id: slot.id,
      sectionSlot: slot.id,
      label: slot.label,
      imageUrl: slot.imageUrl,
      isActive: false,
    })),
  }
}

/**
 * Tolerant read: an unknown slot is dropped, a non-https video is dropped, and
 * a missing `isActive` follows whether a usable video was stored. A malformed
 * document is the images view, never a broken page.
 */
export function normaliseLandingShowcase(raw: unknown): LandingShowcase {
  const base = defaultLandingShowcase()
  if (!raw || typeof raw !== "object") return base

  const input = raw as { defaultMode?: unknown; items?: unknown }
  const defaultMode: LandingShowcaseMode = input.defaultMode === "videos" ? "videos" : "images"

  const rawItems = Array.isArray(input.items)
    ? input.items
    : input.items && typeof input.items === "object"
      ? Object.entries(input.items as Record<string, unknown>).map(([key, value]) =>
          value && typeof value === "object" ? { id: key, sectionSlot: key, ...(value as object) } : null,
        )
      : []

  const bySlot = new Map<string, Record<string, unknown>>()
  for (const entry of rawItems) {
    if (!entry || typeof entry !== "object") continue
    const item = entry as Record<string, unknown>
    const slotId =
      typeof item.sectionSlot === "string" ? item.sectionSlot : typeof item.id === "string" ? item.id : ""
    if (!slotFor(slotId)) continue
    bySlot.set(slotId, item)
  }

  const items = base.items.map((item) => {
    const stored = bySlot.get(item.sectionSlot)
    if (!stored) return item
    const videoUrl = usableVideoUrl(stored.videoUrl)
    return {
      ...item,
      videoUrl: videoUrl ?? undefined,
      isActive: videoUrl ? stored.isActive !== false : false,
    }
  })

  return { defaultMode, items }
}

/** Active videos keyed by slot id — what the page renders in `videos` mode. */
export function showcaseVideos(showcase: LandingShowcase): Record<string, string> {
  const videos: Record<string, string> = {}
  for (const item of showcase.items) {
    if (item.isActive && item.videoUrl) videos[item.sectionSlot] = item.videoUrl
  }
  return videos
}

/** The mode the page opens in: the admin default, unless no video can show. */
export function landingShowcaseMode(showcase: LandingShowcase): LandingShowcaseMode {
  if (showcase.defaultMode !== "videos") return "images"
  return Object.keys(showcaseVideos(showcase)).length > 0 ? "videos" : "images"
}

export type ShowcaseMediaKind = "file" | "youtube"

export interface ShowcaseMediaSource {
  kind: ShowcaseMediaKind
  /** What the page plays: the file itself, or a YouTube embed. */
  src: string
  /** YouTube poster frame — the screenshot is used for a file. */
  poster?: string
}

const YOUTUBE_EMBED_PARAMS =
  "autoplay=1&mute=1&loop=1&playsinline=1&rel=0&modestbranding=1&controls=1"

/**
 * A stored URL is either a video file or a YouTube page. YouTube cannot be
 * played by a `<video>` element, so it is rewritten into a muted, looping
 * nocookie embed of the same video (`loop` needs the id as `playlist`).
 */
export function showcaseMediaFor(url: string): ShowcaseMediaSource {
  const youTubeId = youTubeVideoId(url)
  if (youTubeId) {
    return {
      kind: "youtube",
      src: `https://www.youtube-nocookie.com/embed/${youTubeId}?${YOUTUBE_EMBED_PARAMS}&playlist=${youTubeId}`,
      poster: youTubeThumbnailUrl(url) ?? undefined,
    }
  }
  return { kind: "file", src: url }
}
