import { normalizeSocialPlatform } from "./platforms"
import type {
  SocialAccountChannel,
  SocialAccountStatus,
  SocialPlatform,
  SocialPostTarget,
} from "@/lib/types/social"

function recordOf(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null
}

function stringAt(record: Record<string, unknown> | null, keys: string[]): string | undefined {
  if (!record) return undefined
  for (const key of keys) {
    const value = record[key]
    if (typeof value === "string" && value.trim()) return value.trim()
  }
  return undefined
}

function arrayFrom(value: unknown): unknown[] {
  if (Array.isArray(value)) return value
  const record = recordOf(value)
  if (!record) return []
  for (const key of ["data", "accounts", "socialAccounts", "items", "results"]) {
    if (Array.isArray(record[key])) return record[key] as unknown[]
  }
  for (const key of ["data", "result"]) {
    const nested = recordOf(record[key])
    if (nested) {
      const found = arrayFrom(nested)
      if (found.length > 0) return found
    }
  }
  return []
}

export interface NormalizedSocialAccount {
  platform: SocialPlatform
  bundleAccountId?: string
  handle?: string
  displayName?: string
  avatarUrl?: string
  channels?: SocialAccountChannel[]
  status: SocialAccountStatus
}

function channelsFrom(record: Record<string, unknown>): SocialAccountChannel[] | undefined {
  const channels: SocialAccountChannel[] = []
  for (const item of arrayFrom(record.channels)) {
    const channel = recordOf(item)
    if (!channel) continue
    const id = stringAt(channel, ["id", "channelId", "channel_id"])
    if (!id) continue
    channels.push({
      id,
      ...(stringAt(channel, ["name", "title"]) ? { name: stringAt(channel, ["name", "title"]) } : {}),
      ...(stringAt(channel, ["username", "handle"]) ? { username: stringAt(channel, ["username", "handle"]) } : {}),
      ...(stringAt(channel, ["address", "url"]) ? { address: stringAt(channel, ["address", "url"]) } : {}),
    })
  }
  return channels.length > 0 ? channels : undefined
}

export function normalizeSocialAccounts(raw: unknown): NormalizedSocialAccount[] {
  const accounts: NormalizedSocialAccount[] = []
  for (const item of arrayFrom(raw)) {
    const outer = recordOf(item)
    if (!outer) continue
    const record = recordOf(outer.socialAccount) ?? recordOf(outer.account) ?? outer
    const platform = normalizeSocialPlatform(
      stringAt(record, ["type", "platform", "socialAccountType", "social_account_type", "network"]),
    )
    if (!platform) continue
    const channels = channelsFrom(record)
    accounts.push({
      platform,
      bundleAccountId: stringAt(record, ["id", "_id", "socialAccountId", "social_account_id", "accountId"]),
      handle: stringAt(record, ["username", "handle", "accountName", "account_name"]),
      displayName: stringAt(record, ["name", "displayName", "display_name", "title"]),
      avatarUrl: stringAt(record, ["avatarUrl", "avatar_url", "profileImage", "profile_image", "picture"]),
      ...(channels ? { channels } : {}),
      status: record.status === "disconnected" || record.connected === false ? "disconnected" : "connected",
    })
  }
  return accounts
}

export interface NormalizedProviderPost {
  bundlePostId?: string
  status?: string
  permalink?: string
  postedAt?: number
  updatedAt?: number
  error?: string
  targets: SocialPostTarget[]
}

function targetFrom(item: unknown): SocialPostTarget | null {
  const outer = recordOf(item)
  if (!outer) return null
  const record = recordOf(outer.socialAccount) ?? recordOf(outer.account) ?? outer
  const platform = normalizeSocialPlatform(
    stringAt(record, ["type", "platform", "socialAccountType", "social_account_type", "network"]),
  )
  if (!platform) return null
  const status = (stringAt(record, ["status", "state"]) ?? "").toUpperCase()
  return {
    platform,
    status:
      status === "POSTED" || status === "PUBLISHED"
        ? "posted"
        : status === "ERROR" || status === "FAILED" || status === "DELETED"
          ? "failed"
          : status === "PENDING" || status === "PROCESSING" || status === "SCHEDULED" || status === "RETRYING"
            ? "pending"
            : "unknown",
    ...(status ? { providerStatus: status } : {}),
    ...(stringAt(record, ["permalink", "url", "postUrl", "post_url"])
      ? { permalink: stringAt(record, ["permalink", "url", "postUrl", "post_url"]) }
      : {}),
    ...(stringAt(record, ["error", "errorMessage", "error_message", "message"])
      ? { error: stringAt(record, ["error", "errorMessage", "error_message", "message"]) }
      : {}),
  }
}

export function normalizeProviderPost(raw: unknown): NormalizedProviderPost {
  const outer = recordOf(raw)
  let inner = recordOf(outer?.post) ?? outer
  if (inner && !stringAt(inner, ["id", "status"]) && recordOf(inner.data)) {
    inner = recordOf(inner.data)
  }
  if (inner && !stringAt(inner, ["id", "status"]) && recordOf(inner.post)) {
    inner = recordOf(inner.post)
  }
  const targets = [
    ...arrayFrom(inner?.targets),
    ...arrayFrom(inner?.socialAccounts),
    ...arrayFrom(inner?.results),
    ...arrayFrom(inner?.accounts),
  ]
    .map(targetFrom)
    .filter((target): target is SocialPostTarget => target !== null)

  const updatedAtRaw = inner?.updatedAt ?? inner?.updated_at
  const updatedAt =
    typeof updatedAtRaw === "number"
      ? updatedAtRaw
      : typeof updatedAtRaw === "string"
        ? Date.parse(updatedAtRaw)
        : undefined
  const postedAtRaw = inner?.postedDate ?? inner?.postedAt ?? inner?.posted_at
  const postedAt =
    typeof postedAtRaw === "number"
      ? postedAtRaw
      : typeof postedAtRaw === "string"
        ? Date.parse(postedAtRaw)
        : undefined
  const externalData = recordOf(inner?.externalData)
  const externalPermalink = externalData
    ? Object.values(externalData)
        .map((value) => stringAt(recordOf(value), ["permalink", "url"]))
        .find((value): value is string => Boolean(value))
    : undefined
  const error =
    stringAt(inner, ["error", "errorsVerbose", "errors", "errorMessage", "error_message"]) ??
    (Array.isArray(inner?.errors) ? String(inner.errors[0] ?? "") : undefined)

  return {
    bundlePostId: stringAt(inner, ["id", "postId", "post_id", "_id"]),
    status: stringAt(inner, ["status", "state"])?.toUpperCase(),
    permalink: stringAt(inner, ["permalink", "url", "postUrl", "post_url"]) ?? externalPermalink,
    ...(Number.isFinite(postedAt) ? { postedAt } : {}),
    ...(Number.isFinite(updatedAt) ? { updatedAt } : {}),
    ...(error ? { error } : {}),
    targets,
  }
}
