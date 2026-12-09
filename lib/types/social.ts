import type { ObjectId } from "mongodb"

/**
 * Social publishing (bundle.social) — shared document and view types.
 *
 * A social workspace belongs to exactly one owner: a connected business or a
 * project. Every row below the workspace carries `workspaceId`; only the
 * workspace carries `ownerType`/`ownerId`, so a business and a project can
 * never share accounts, posts or uploads.
 */

export const SOCIAL_PLATFORMS = [
  "linkedin",
  "x",
  "facebook",
  "instagram",
  "youtube",
  "tiktok",
  "threads",
  "pinterest",
  "reddit",
  "discord",
  "slack",
  "bluesky",
  "mastodon",
  "google_business",
  "snapchat",
] as const

export type SocialPlatform = (typeof SOCIAL_PLATFORMS)[number]

export type SocialOwnerType = "business" | "project"

export type SocialWorkspaceStatus = "local" | "creating" | "active" | "failed" | "delete_pending"

export type SocialAccountStatus = "connected" | "disconnected"

export interface SocialAccountChannel {
  id: string
  name?: string
  username?: string
  address?: string
}

export interface SocialPlatformSettings {
  boardName?: string
  subreddit?: string
  channelId?: string
}

export type SocialPostMode = "draft" | "schedule" | "publish"

export type SocialPostStatus =
  | "draft"
  | "queued"
  | "scheduled"
  | "processing"
  | "posted"
  | "partial"
  | "retrying"
  | "review"
  | "error"
  | "cancelled"
  | "needs_attention"
  | "unknown"

export type SocialTargetStatus = "pending" | "posted" | "failed" | "unknown"

export interface SocialWorkspaceDoc {
  _id?: ObjectId
  id: string
  /** Same as `id`; every child row uses this value. */
  workspaceId: string
  ownerType: SocialOwnerType
  ownerId: string
  bundleTeamId?: string
  organizationId?: string
  status: SocialWorkspaceStatus
  lastError?: string
  lastSyncedAt?: number
  createdAt: number
  updatedAt: number
}

export interface SocialAccountDoc {
  _id?: ObjectId
  id: string
  workspaceId: string
  platform: SocialPlatform
  bundleAccountId?: string
  handle?: string
  displayName?: string
  avatarUrl?: string
  channels?: SocialAccountChannel[]
  status: SocialAccountStatus
  connectedAt: number
  disconnectedAt?: number
  createdAt: number
  updatedAt: number
}

export interface SocialPostTarget {
  platform: SocialPlatform
  status: SocialTargetStatus
  providerStatus?: string
  permalink?: string
  error?: string
}

export interface SocialPostDoc {
  _id?: ObjectId
  id: string
  workspaceId: string
  /** The project whose credits and Studio drafts this post belongs to. */
  projectId: string
  /** The account whose credits were spent. */
  creditUserId: string
  referenceKey: string
  idempotencyKey: string
  bundlePostId?: string
  status: SocialPostStatus
  providerStatus?: string
  title: string
  caption: string
  platforms: SocialPlatform[]
  overrides?: Partial<Record<SocialPlatform, string>>
  settings?: Partial<Record<SocialPlatform, SocialPlatformSettings>>
  mediaUrls: string[]
  /** Cache key → provider upload id. */
  uploadIds?: Partial<Record<SocialPlatform, string[]>>
  scheduledFor?: number
  postedAt?: number
  permalink?: string
  targets: SocialPostTarget[]
  providerUpdatedAt?: number
  reconcileState?: "pending" | "settled"
  lastError?: string
  creditsCharged: number
  refundedAt?: number
  createdAt: number
  updatedAt: number
}

export interface SocialUploadDoc {
  _id?: ObjectId
  id: string
  workspaceId: string
  url: string
  uploadId: string
  createdAt: number
}

export interface SocialAccountView {
  id: string
  platform: SocialPlatform
  handle?: string
  displayName?: string
  avatarUrl?: string
  channels?: SocialAccountChannel[]
  status: SocialAccountStatus
}

export interface SocialPostView {
  id: string
  status: SocialPostStatus
  providerStatus?: string
  title: string
  caption: string
  platforms: SocialPlatform[]
  overrides?: Partial<Record<SocialPlatform, string>>
  settings?: Partial<Record<SocialPlatform, SocialPlatformSettings>>
  mediaUrls: string[]
  scheduledFor?: number
  postedAt?: number
  permalink?: string
  targets: SocialPostTarget[]
  error?: string
  creditsCharged: number
  refunded: boolean
  createdAt: number
  updatedAt: number
}

export interface SocialWorkspaceSnapshot {
  configured: boolean
  enabled: boolean
  planIncluded: boolean
  planMessage?: string
  providerStatus: "unconfigured" | "ready" | "failed"
  cost: number
  accounts: SocialAccountView[]
  posts: SocialPostView[]
}

export interface SocialDraftView {
  id: string
  title: string
  body: string
  type: string
  createdAt: number
}
