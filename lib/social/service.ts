import "server-only"

import { contentItemsCol, socialAccountsCol, socialPostsCol, socialUploadsCol, socialWorkspacesCol } from "@/lib/db/collections"
import { getPublicBaseUrl } from "@/lib/env"
import { logger } from "@/lib/logging/logger"
import { cryptoId } from "@/lib/store/store"
import { isBundleSocialConfigured } from "./config"
import {
  BundleSocialError,
  createPortalLink,
  createPost,
  createTeam,
  deletePost,
  disconnectSocialAccount as disconnectProviderAccount,
  getPost,
  getPostByReferenceKey,
  listSocialAccounts,
  retryPost,
  uploadFromDataUrl,
  uploadFromUrl,
} from "./bundle/client"
import { socialPublishDenial } from "./access"
import { chargeSocialPostCredits, getSocialPostCost, refundSocialPostCredits } from "./credits"
import { SocialError, SocialInsufficientCreditsError, SocialPlanDeniedError, SocialValidationError } from "./errors"
import { isSocialPublishingEnabledForUser } from "@/lib/connected-business/social/flags"
import { buildProviderPostData, titleFromCaption } from "./provider-payload"
import { normalizeProviderPost, normalizeSocialAccounts } from "./provider-normalize"
import type { SocialScope } from "./scope"
import { derivePostStatus, viewStatusForProvider } from "./status"
import type {
  SocialAccountDoc,
  SocialAccountView,
  SocialDraftView,
  SocialPlatform,
  SocialPostDoc,
  SocialPostStatus,
  SocialPostTarget,
  SocialPostView,
  SocialWorkspaceDoc,
  SocialWorkspaceSnapshot,
} from "@/lib/types/social"
import { validateSocialPost, type SocialPostInput } from "./validation"

const RECONCILE_GRACE_MS = 15 * 60 * 1000
const WORKSPACE_CREATE_LEASE_MS = 5 * 60 * 1000

function now(): number {
  return Date.now()
}

function isDuplicateKey(error: unknown): boolean {
  return Boolean(error && typeof error === "object" && (error as { code?: number }).code === 11000)
}

function workspaceIdOf(workspace: SocialWorkspaceDoc): string {
  return workspace.workspaceId || workspace.id
}

/** MongoDB rejects `$set: { _id }` and stores `undefined` as a null-ish value. */
function updateSet(value: Record<string, unknown>): Record<string, unknown> {
  const { _id, ...rest } = value
  void _id
  return Object.fromEntries(Object.entries(rest).filter(([, item]) => item !== undefined))
}

export function toSocialAccountView(doc: SocialAccountDoc): SocialAccountView {
  return {
    id: doc.id,
    platform: doc.platform,
    ...(doc.handle ? { handle: doc.handle } : {}),
    ...(doc.displayName ? { displayName: doc.displayName } : {}),
    ...(doc.avatarUrl ? { avatarUrl: doc.avatarUrl } : {}),
    ...(doc.channels?.length ? { channels: doc.channels } : {}),
    status: doc.status,
  }
}

export function toSocialPostView(doc: SocialPostDoc): SocialPostView {
  return {
    id: doc.id,
    status: doc.status,
    ...(doc.providerStatus ? { providerStatus: doc.providerStatus } : {}),
    title: doc.title,
    caption: doc.caption,
    platforms: doc.platforms,
    ...(doc.overrides ? { overrides: doc.overrides } : {}),
    ...(doc.settings ? { settings: doc.settings } : {}),
    mediaUrls: doc.mediaUrls.map((url) => (url.startsWith("data:") ? "Generated media" : url)),
    ...(doc.scheduledFor ? { scheduledFor: doc.scheduledFor } : {}),
    ...(doc.postedAt ? { postedAt: doc.postedAt } : {}),
    ...(doc.permalink ? { permalink: doc.permalink } : {}),
    targets: doc.targets,
    ...(doc.lastError ? { error: doc.lastError } : {}),
    creditsCharged: doc.creditsCharged,
    refunded: Boolean(doc.refundedAt),
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  }
}

function ensureSocialEnabled(scope: SocialScope): void {
  if (!isBundleSocialConfigured()) {
    throw new SocialError("SOCIAL_NOT_CONFIGURED", "Social publishing is not configured yet.", 503)
  }
  if (!isSocialPublishingEnabledForUser(scope.planOwnerId)) {
    throw new SocialError("SOCIAL_DISABLED", "Social publishing is not open for this account yet.", 503)
  }
}

async function requirePlan(scope: SocialScope): Promise<void> {
  const denial = await socialPublishDenial(scope.planOwnerId)
  if (denial) throw new SocialPlanDeniedError(denial.code, denial.message)
}

async function findWorkspace(scope: SocialScope): Promise<SocialWorkspaceDoc | null> {
  return (await socialWorkspacesCol()).findOne({
    ownerType: scope.ownerType,
    ownerId: scope.ownerId,
  })
}

/**
 * A draft does not need a provider team. Keep one local workspace so drafts
 * survive a reload, and create the bundle team only when the founder connects
 * an account or publishes.
 */
async function ensureDraftWorkspace(scope: SocialScope): Promise<SocialWorkspaceDoc> {
  ensureSocialEnabled(scope)
  const existing = await findWorkspace(scope)
  if (existing?.status === "delete_pending") {
    throw new SocialError("SOCIAL_WORKSPACE_DELETING", "This social workspace is being removed. Try again shortly.", 409)
  }
  if (existing) return existing

  const id = `social_ws_${cryptoId()}`
  const at = now()
  const workspace: SocialWorkspaceDoc = {
    id,
    workspaceId: id,
    ownerType: scope.ownerType,
    ownerId: scope.ownerId,
    status: "local",
    createdAt: at,
    updatedAt: at,
  }
  try {
    await (await socialWorkspacesCol()).insertOne(workspace)
    return workspace
  } catch (error) {
    if (!isDuplicateKey(error)) throw error
    const raced = await findWorkspace(scope)
    if (raced) return raced
    throw error
  }
}

export async function ensureSocialWorkspace(scope: SocialScope): Promise<SocialWorkspaceDoc> {
  ensureSocialEnabled(scope)
  const col = await socialWorkspacesCol()
  const existing = await findWorkspace(scope)
  if (existing) {
    if (existing.status === "active") return existing
    if (existing.status === "creating" && now() - existing.updatedAt < WORKSPACE_CREATE_LEASE_MS) {
      throw new SocialError("SOCIAL_CONNECT_IN_PROGRESS", "This workspace is still connecting. Try again in a moment.", 409)
    }
    if (existing.status === "delete_pending") {
      throw new SocialError("SOCIAL_CONNECT_IN_PROGRESS", "This workspace is being removed. Try again later.", 409)
    }
  }

  const id = `social_ws_${cryptoId()}`
  const at = now()
  const workspace: SocialWorkspaceDoc = {
    id,
    workspaceId: id,
    ownerType: scope.ownerType,
    ownerId: scope.ownerId,
    status: "creating",
    createdAt: at,
    updatedAt: at,
  }

  if (existing) {
    const claimed = await col.updateOne(
      { id: existing.id, status: { $in: ["failed", "local", "creating"] } },
      { $set: { status: "creating", lastError: "", updatedAt: at } },
    )
    if (claimed.modifiedCount === 0) {
      throw new SocialError("SOCIAL_CONNECT_IN_PROGRESS", "This workspace is still connecting. Try again in a moment.", 409)
    }
  } else {
    try {
      await col.insertOne(workspace)
    } catch (error) {
      if (!isDuplicateKey(error)) throw error
      const raced = await findWorkspace(scope)
      if (raced?.status === "active") return raced
      throw new SocialError("SOCIAL_CONNECT_IN_PROGRESS", "This workspace is still connecting. Try again in a moment.", 409)
    }
  }

  try {
    const teamName = (scope.projectName.trim() || "Atai workspace").slice(0, 80).padEnd(3, " ")
    const team = await createTeam(teamName)
    const active: SocialWorkspaceDoc = {
      ...(existing ?? workspace),
      id: existing?.id ?? workspace.id,
      workspaceId: existing?.workspaceId ?? workspace.workspaceId,
      status: "active",
      bundleTeamId: team.teamId,
      ...(team.organizationId ? { organizationId: team.organizationId } : {}),
      lastError: undefined,
      updatedAt: now(),
    }
    await col.updateOne(
      { id: active.id },
      {
        $set: {
          status: "active",
          bundleTeamId: team.teamId,
          ...(team.organizationId ? { organizationId: team.organizationId } : {}),
          updatedAt: active.updatedAt,
        },
        $unset: { lastError: "" },
      },
    )
    return active
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not create the social workspace."
    await col.updateOne(
      { id: existing?.id ?? workspace.id },
      { $set: { status: "failed", lastError: message, updatedAt: now() } },
    )
    if (error instanceof BundleSocialError) {
      throw new SocialError("SOCIAL_PROVIDER_ERROR", message, 502)
    }
    throw error
  }
}

export async function createConnectLink(scope: SocialScope): Promise<{ url: string }> {
  ensureSocialEnabled(scope)
  await requirePlan(scope)
  const workspace = await ensureSocialWorkspace(scope)
  if (!workspace.bundleTeamId) {
    throw new SocialError("SOCIAL_PROVIDER_ERROR", "This workspace has no social team yet.", 502)
  }

  const redirectUrl = `${getPublicBaseUrl()}${scope.returnPath}?social=connected`
  const socialAccountTypes: SocialPlatform[] = [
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
  ]
  try {
    return await createPortalLink({ teamId: workspace.bundleTeamId, redirectUrl, socialAccountTypes })
  } catch (error) {
    // Mastodon needs the founder's own server URL. The hosted portal can ask for
    // it, but some API versions reject a portal request that lists MASTODON
    // without `serverUrl`; do not let that block every other platform.
    if (
      error instanceof BundleSocialError &&
      (error.status === 400 || error.status === 422) &&
      socialAccountTypes.includes("mastodon")
    ) {
      try {
        return await createPortalLink({
          teamId: workspace.bundleTeamId,
          redirectUrl,
          socialAccountTypes: socialAccountTypes.filter((platform) => platform !== "mastodon"),
        })
      } catch (retryError) {
        error = retryError
      }
    }
    if (error instanceof BundleSocialError) {
      throw new SocialError("SOCIAL_PROVIDER_ERROR", error.message, error.status === 429 ? 429 : 502)
    }
    throw error
  }
}

/** Sync accounts for a workspace already resolved by a webhook. */
export async function syncAccountsForWorkspace(workspace: SocialWorkspaceDoc): Promise<SocialAccountDoc[]> {
  if (!workspace.bundleTeamId) return []
  const raw = await listSocialAccounts(workspace.bundleTeamId)
  const normalized = normalizeSocialAccounts(raw)
  const col = await socialAccountsCol()
  const at = now()
  const seen = new Set<SocialPlatform>()

  for (const account of normalized) {
    seen.add(account.platform)
    await col.updateOne(
      { workspaceId: workspaceIdOf(workspace), platform: account.platform },
      {
        $set: {
          workspaceId: workspaceIdOf(workspace),
          platform: account.platform,
          status: account.status,
          ...(account.bundleAccountId ? { bundleAccountId: account.bundleAccountId } : {}),
          ...(account.handle ? { handle: account.handle } : {}),
          ...(account.displayName ? { displayName: account.displayName } : {}),
          ...(account.avatarUrl ? { avatarUrl: account.avatarUrl } : {}),
          channels: account.channels ?? [],
          updatedAt: at,
        },
        $setOnInsert: {
          id: `social_account_${cryptoId()}`,
          connectedAt: at,
          createdAt: at,
        },
      },
      { upsert: true },
    )
  }

  await col.updateMany(
    {
      workspaceId: workspaceIdOf(workspace),
      ...(seen.size > 0 ? { platform: { $nin: [...seen] } } : {}),
      status: "connected",
    },
    { $set: { status: "disconnected", disconnectedAt: at, updatedAt: at } },
  )

  await (await socialWorkspacesCol()).updateOne(
    { id: workspace.id },
    { $set: { lastSyncedAt: at, updatedAt: at } },
  )
  return col.find({ workspaceId: workspaceIdOf(workspace) }).toArray()
}

export async function syncSocialAccounts(scope: SocialScope): Promise<SocialAccountDoc[]> {
  const workspace = await findWorkspace(scope)
  if (!workspace || !workspace.bundleTeamId || workspace.status === "failed") return []
  try {
    return await syncAccountsForWorkspace(workspace)
  } catch (error) {
    if (error instanceof BundleSocialError) {
      throw new SocialError("SOCIAL_PROVIDER_ERROR", error.message, error.status === 429 ? 429 : 502)
    }
    throw error
  }
}

export async function disconnectSocialAccount(scope: SocialScope, platform: SocialPlatform): Promise<SocialAccountDoc[]> {
  const workspace = await findWorkspace(scope)
  if (!workspace?.bundleTeamId) {
    throw new SocialError("SOCIAL_ACCOUNT_NOT_CONNECTED", "That account is not connected.", 409)
  }
  try {
    await disconnectProviderAccount({ teamId: workspace.bundleTeamId, type: platform })
  } catch (error) {
    // The provider already has no such account; the local row still needs to
    // be marked disconnected so the UI matches reality.
    if (!(error instanceof BundleSocialError && error.status === 404)) {
      if (error instanceof BundleSocialError) {
        throw new SocialError("SOCIAL_PROVIDER_ERROR", error.message, error.status === 429 ? 429 : 502)
      }
      throw error
    }
  }

  const at = now()
  await (await socialAccountsCol()).updateOne(
    { workspaceId: workspaceIdOf(workspace), platform },
    { $set: { status: "disconnected", disconnectedAt: at, updatedAt: at } },
  )
  await (await socialPostsCol()).updateMany(
    { workspaceId: workspaceIdOf(workspace), platforms: platform, status: { $in: ["queued", "scheduled"] } },
    {
      $set: {
        status: "needs_attention",
        lastError: "The account was disconnected before this post was published.",
        updatedAt: at,
      },
    },
  )
  return syncSocialAccounts(scope)
}

async function connectedPlatforms(workspaceId: string): Promise<Set<SocialPlatform>> {
  const accounts = await (await socialAccountsCol())
    .find({ workspaceId, status: "connected" })
    .project({ platform: 1 })
    .toArray()
  return new Set(accounts.map((account) => account.platform))
}

function targetsForPlatforms(platforms: SocialPlatform[]): SocialPostTarget[] {
  return platforms.map((platform) => ({ platform, status: "pending" }))
}

async function uploadMedia(
  workspace: SocialWorkspaceDoc,
  mediaUrls: string[],
): Promise<{ uploadIds: string[]; mediaUrls: string[] }> {
  if (mediaUrls.length === 0) return { uploadIds: [], mediaUrls: [] }
  if (!workspace.bundleTeamId) throw new SocialError("SOCIAL_PROVIDER_ERROR", "This workspace has no social team yet.", 502)
  const uploads = await socialUploadsCol()
  const uploadIds: string[] = []
  const resolvedMediaUrls: string[] = []
  for (const url of mediaUrls) {
    if (url.startsWith("data:")) {
      const uploaded = await uploadFromDataUrl({ teamId: workspace.bundleTeamId, dataUrl: url, timeoutMs: 40_000 })
      uploadIds.push(uploaded.uploadId)
      resolvedMediaUrls.push(uploaded.url ?? `bundle-upload://${uploaded.uploadId}`)
      continue
    }
    const cached = await uploads.findOne({ workspaceId: workspaceIdOf(workspace), url })
    if (cached) {
      uploadIds.push(cached.uploadId)
      resolvedMediaUrls.push(url)
      continue
    }
    const uploaded = await uploadFromUrl({ teamId: workspace.bundleTeamId, url, timeoutMs: 40_000 })
    await uploads.updateOne(
      { workspaceId: workspaceIdOf(workspace), url },
      {
        $setOnInsert: {
          id: `social_upload_${cryptoId()}`,
          workspaceId: workspaceIdOf(workspace),
          url,
          uploadId: uploaded.uploadId,
          createdAt: now(),
        },
      },
      { upsert: true },
    )
    uploadIds.push(uploaded.uploadId)
    resolvedMediaUrls.push(url)
  }
  return { uploadIds, mediaUrls: resolvedMediaUrls }
}

function applyProviderPost(doc: SocialPostDoc, raw: unknown): SocialPostDoc {
  const normalized = normalizeProviderPost(raw)
  const providerStatus = normalized.status
  const statusFromOverall = (status: SocialPostTarget["status"]): SocialPostTarget["status"] =>
    status !== "unknown"
      ? status
      : providerStatus === "POSTED"
        ? "posted"
        : providerStatus === "ERROR" || providerStatus === "DELETED"
          ? "failed"
          : providerStatus === "SCHEDULED" || providerStatus === "PROCESSING" || providerStatus === "RETRYING"
            ? "pending"
            : status
  const providerTargets = new Map(normalized.targets.map((target) => [target.platform, target]))
  const platforms = [...new Set([...doc.platforms, ...providerTargets.keys()])]
  const targets = platforms.map((platform) => {
    const providerTarget = providerTargets.get(platform)
    if (providerTarget) return { ...providerTarget, status: statusFromOverall(providerTarget.status) }
    const stored = doc.targets.find((target) => target.platform === platform)
    return {
      platform,
      status: statusFromOverall(stored?.status ?? "unknown"),
      ...(providerStatus === "ERROR" && normalized.error ? { error: normalized.error } : {}),
    }
  })
  const status = normalized.status ? derivePostStatus({ providerStatus, targets }) : doc.status
  const providerUpdatedAt = normalized.updatedAt ?? now()
  if (doc.providerUpdatedAt && providerUpdatedAt < doc.providerUpdatedAt) return doc
  return {
    ...doc,
    ...(normalized.bundlePostId ? { bundlePostId: normalized.bundlePostId } : {}),
    ...(normalized.status ? { providerStatus: normalized.status } : {}),
    ...(normalized.permalink ? { permalink: normalized.permalink } : {}),
    status,
    targets,
    providerUpdatedAt,
    ...(normalized.postedAt
      ? { postedAt: normalized.postedAt }
      : status === "posted" || status === "partial"
        ? { postedAt: doc.postedAt ?? now() }
        : {}),
    ...(status === "error"
      ? { lastError: normalized.error ?? doc.lastError ?? "bundle.social reported an error." }
      : normalized.status && doc.lastError
        ? { lastError: "" }
        : {}),
    updatedAt: now(),
  }
}

export async function applyProviderPostToStoredPost(postId: string, raw: unknown): Promise<SocialPostDoc | null> {
  const col = await socialPostsCol()
  const doc = await col.findOne({ id: postId })
  if (!doc) return null
  const next = applyProviderPost(doc, raw)
  await col.updateOne({ id: doc.id }, { $set: updateSet(next as unknown as Record<string, unknown>) })
  return next
}

async function insertPost(doc: SocialPostDoc): Promise<boolean> {
  try {
    await (await socialPostsCol()).insertOne(doc)
    return true
  } catch (error) {
    if (isDuplicateKey(error)) return false
    throw error
  }
}

export async function createSocialPost(scope: SocialScope, input: SocialPostInput): Promise<SocialPostView> {
  ensureSocialEnabled(scope)
  await requirePlan(scope)

  const validation = validateSocialPost(input)
  if (!validation.ok) throw new SocialValidationError(validation.errors)

  const idempotencyKey = input.idempotencyKey?.trim() || `auto_${cryptoId()}`
  const col = await socialPostsCol()
  const workspace =
    input.mode === "draft" ? await ensureDraftWorkspace(scope) : await ensureSocialWorkspace(scope)
  const workspaceId = workspaceIdOf(workspace)
  const duplicate = await col.findOne({ workspaceId, idempotencyKey })
  if (duplicate) return toSocialPostView(duplicate)

  const at = now()
  const postId = `social_post_${cryptoId()}`
  const platforms = [...new Set(input.platforms)]
  const base: SocialPostDoc = {
    id: postId,
    workspaceId,
    projectId: scope.projectId,
    creditUserId: scope.creditUserId,
    referenceKey: postId,
    idempotencyKey,
    status: "draft",
    title: titleFromCaption(input.caption),
    caption: input.caption.trim(),
    platforms,
    ...(input.overrides ? { overrides: input.overrides } : {}),
    ...(input.settings ? { settings: input.settings } : {}),
    mediaUrls: (input.mediaUrls ?? []).map((url) => url.trim()).filter(Boolean),
    targets: targetsForPlatforms(platforms),
    ...(input.mode === "schedule" && input.scheduledFor ? { scheduledFor: input.scheduledFor } : {}),
    creditsCharged: 0,
    createdAt: at,
    updatedAt: at,
  }

  if (input.mode === "draft") {
    if (!(await insertPost(base))) {
      const existing = await col.findOne({ workspaceId, idempotencyKey })
      if (existing) return toSocialPostView(existing)
      throw new SocialError("SOCIAL_POST_DUPLICATE", "That post was already saved. Refresh and try again.", 409)
    }
    const stored = await col.findOne({ id: postId })
    return toSocialPostView(stored ?? base)
  }

  const connected = await connectedPlatforms(workspaceId)
  const missing = platforms.filter((platform) => !connected.has(platform))
  if (missing.length > 0) {
    throw new SocialError(
      "SOCIAL_ACCOUNT_NOT_CONNECTED",
      `Connect ${missing.join(", ")} before publishing this post.`,
      409,
      { platforms: missing },
    )
  }

  const queued: SocialPostDoc = { ...base, status: "queued" }
  if (!(await insertPost(queued))) {
    const existing = await col.findOne({ workspaceId, idempotencyKey })
    if (existing) return toSocialPostView(existing)
    throw new SocialError("SOCIAL_POST_DUPLICATE", "That post was already queued. Refresh and try again.", 409)
  }

  const cost = await getSocialPostCost()
  if (cost > 0) {
    const charged = await chargeSocialPostCredits({
      userId: scope.creditUserId,
      projectId: scope.projectId,
      postId,
      amount: cost,
    })
    if (!charged) {
      await col.deleteOne({ id: postId })
      const { getAvailableCredits } = await import("@/lib/billing/credit-service")
      const available = await getAvailableCredits(scope.creditUserId)
      throw new SocialInsufficientCreditsError(cost, available)
    }
    await col.updateOne({ id: postId }, { $set: { creditsCharged: cost, updatedAt: now() } })
  }

  try {
    const uploadedMedia = await uploadMedia(workspace, queued.mediaUrls)
    if (!workspace.bundleTeamId) throw new SocialError("SOCIAL_PROVIDER_ERROR", "This workspace has no social team yet.", 502)

    const raw = await createPost({
      teamId: workspace.bundleTeamId,
      title: queued.title,
      status: "SCHEDULED",
      postDate: new Date(input.mode === "schedule" && input.scheduledFor ? input.scheduledFor : now()).toISOString(),
      socialAccountTypes: platforms,
      data: buildProviderPostData(input, uploadedMedia.uploadIds),
      referenceKey: queued.referenceKey,
    })

    const current = (await col.findOne({ id: postId })) ?? queued
    const applied = applyProviderPost(
      { ...current, creditsCharged: cost, mediaUrls: uploadedMedia.mediaUrls },
      raw,
    )
    const settled: SocialPostDoc = { ...applied, reconcileState: "settled" }
    await col.updateOne({ id: postId }, { $set: updateSet(settled as unknown as Record<string, unknown>) })
    return toSocialPostView(settled)
  } catch (error) {
    const definite =
      error instanceof BundleSocialError && error.status >= 400 && error.status < 500 && error.status !== 408
    if (definite) {
      const refunded =
        cost > 0
          ? await refundSocialPostCredits({
              userId: scope.creditUserId,
              projectId: scope.projectId,
              postId,
              amount: cost,
            })
          : false
      const message = error instanceof Error ? error.message : "bundle.social rejected the post."
      await col.updateOne(
        { id: postId },
        {
          $set: {
            status: "error",
            lastError: message,
            ...(refunded ? { refundedAt: now() } : {}),
            reconcileState: "settled",
            updatedAt: now(),
          },
        },
      )
      if (error instanceof BundleSocialError && error.status === 429) {
        throw new SocialError("SOCIAL_RATE_LIMITED", message, 429)
      }
      throw new SocialError("SOCIAL_POST_INVALID", message, 422)
    }

    const message = error instanceof Error ? error.message : "bundle.social did not answer."
    await col.updateOne(
      { id: postId },
      {
        $set: {
          status: "queued",
          lastError: message,
          reconcileState: "pending",
          updatedAt: now(),
        },
      },
    )
    const current = await col.findOne({ id: postId })
    return toSocialPostView(current ?? queued)
  }
}

export async function updateSocialPost(
  scope: SocialScope,
  postId: string,
  patch: Partial<
    Pick<SocialPostInput, "caption" | "platforms" | "overrides" | "settings" | "mediaUrls" | "scheduledFor">
  >,
): Promise<SocialPostView> {
  const workspace = await findWorkspace(scope)
  if (!workspace) throw new SocialError("SOCIAL_POST_NOT_FOUND", "We couldn't find that post.", 404)
  const col = await socialPostsCol()
  const doc = await col.findOne({ id: postId, workspaceId: workspaceIdOf(workspace) })
  if (!doc) throw new SocialError("SOCIAL_POST_NOT_FOUND", "We couldn't find that post.", 404)
  if (doc.status !== "draft") throw new SocialError("SOCIAL_POST_NOT_EDITABLE", "Only a draft can be edited.", 409)

  const nextInput: SocialPostInput = {
    mode: "draft",
    caption: patch.caption ?? doc.caption,
    platforms: patch.platforms ?? doc.platforms,
    overrides: patch.overrides ?? doc.overrides,
    settings: patch.settings ?? doc.settings,
    mediaUrls: patch.mediaUrls ?? doc.mediaUrls,
  }
  const validation = validateSocialPost(nextInput)
  if (!validation.ok) throw new SocialValidationError(validation.errors)

  const updated: SocialPostDoc = {
    ...doc,
    caption: nextInput.caption.trim(),
    title: titleFromCaption(nextInput.caption),
    platforms: [...new Set(nextInput.platforms)],
    ...(nextInput.overrides ? { overrides: nextInput.overrides } : {}),
    ...(nextInput.settings ? { settings: nextInput.settings } : {}),
    mediaUrls: (nextInput.mediaUrls ?? []).map((url) => url.trim()).filter(Boolean),
    targets: targetsForPlatforms([...new Set(nextInput.platforms)]),
    updatedAt: now(),
  }
  await col.updateOne({ id: doc.id }, { $set: updateSet(updated as unknown as Record<string, unknown>) })
  return toSocialPostView(updated)
}

export async function cancelSocialPost(scope: SocialScope, postId: string): Promise<SocialPostView> {
  const workspace = await findWorkspace(scope)
  if (!workspace) throw new SocialError("SOCIAL_POST_NOT_FOUND", "We couldn't find that post.", 404)
  const col = await socialPostsCol()
  const doc = await col.findOne({ id: postId, workspaceId: workspaceIdOf(workspace) })
  if (!doc) throw new SocialError("SOCIAL_POST_NOT_FOUND", "We couldn't find that post.", 404)

  if (doc.status === "draft") {
    await col.deleteOne({ id: doc.id })
    return toSocialPostView(doc)
  }
  if (
    doc.status === "processing" ||
    doc.status === "posted" ||
    doc.status === "partial" ||
    (doc.status === "needs_attention" && doc.postedAt)
  ) {
    throw new SocialError("SOCIAL_POST_NOT_CANCELLABLE", "This post has already been processed.", 409)
  }
  if (doc.status === "cancelled") return toSocialPostView(doc)
  if (!doc.bundlePostId) {
    throw new SocialError("SOCIAL_POST_NOT_CANCELLABLE", "This post has no provider id yet.", 409)
  }

  try {
    await deletePost(doc.bundlePostId)
  } catch (error) {
    // A missing provider post means there is nothing left to cancel.
    if (!(error instanceof BundleSocialError && error.status === 404)) {
      if (error instanceof BundleSocialError) {
        throw new SocialError("SOCIAL_PROVIDER_ERROR", error.message, error.status === 429 ? 429 : 502)
      }
      throw error
    }
  }

  let refundedAt = doc.refundedAt
  if (doc.creditsCharged > 0 && !refundedAt) {
    const refunded = await refundSocialPostCredits({
      userId: doc.creditUserId ?? scope.creditUserId,
      projectId: scope.projectId,
      postId: doc.id,
      amount: doc.creditsCharged,
    })
    if (refunded) refundedAt = now()
  }

  const updated: SocialPostDoc = {
    ...doc,
    status: "cancelled",
    refundedAt,
    reconcileState: "settled",
    updatedAt: now(),
  }
  await col.updateOne({ id: doc.id }, { $set: updateSet(updated as unknown as Record<string, unknown>) })
  return toSocialPostView(updated)
}

export async function retrySocialPost(scope: SocialScope, postId: string): Promise<SocialPostView> {
  ensureSocialEnabled(scope)
  await requirePlan(scope)
  const workspace = await findWorkspace(scope)
  if (!workspace) throw new SocialError("SOCIAL_POST_NOT_FOUND", "We couldn't find that post.", 404)
  const col = await socialPostsCol()
  const doc = await col.findOne({ id: postId, workspaceId: workspaceIdOf(workspace) })
  if (!doc) throw new SocialError("SOCIAL_POST_NOT_FOUND", "We couldn't find that post.", 404)
  if (doc.status !== "error") {
    throw new SocialError("SOCIAL_POST_NOT_RETRYABLE", "Only a failed post can be retried.", 409)
  }
  if (!doc.bundlePostId) {
    throw new SocialError("SOCIAL_POST_NOT_RETRYABLE", "This post has no provider id to retry.", 409)
  }
  if (doc.refundedAt) {
    throw new SocialError(
      "SOCIAL_POST_REFUNDED",
      "This post was refunded. Write a new post instead of retrying it.",
      409,
    )
  }

  try {
    await retryPost(doc.bundlePostId)
  } catch (error) {
    if (error instanceof BundleSocialError) {
      throw new SocialError("SOCIAL_PROVIDER_ERROR", error.message, error.status === 429 ? 429 : 502)
    }
    throw error
  }

  const updated: SocialPostDoc = {
    ...doc,
    status: "retrying",
    lastError: "",
    reconcileState: "pending",
    updatedAt: now(),
  }
  await col.updateOne({ id: doc.id }, { $set: updateSet(updated as unknown as Record<string, unknown>) })
  return toSocialPostView(updated)
}

export async function reconcileSocialPost(doc: SocialPostDoc): Promise<SocialPostDoc> {
  try {
    const raw = doc.bundlePostId
      ? await getPost(doc.bundlePostId)
      : await getPostByReferenceKey(doc.referenceKey)
    const next = applyProviderPost(doc, raw)
    await (await socialPostsCol()).updateOne(
      { id: doc.id },
      { $set: updateSet(next as unknown as Record<string, unknown>) },
    )
    return next
  } catch (error) {
    const notFound = error instanceof BundleSocialError && error.status === 404
    const oldEnough = now() - doc.createdAt > RECONCILE_GRACE_MS
    if (notFound && oldEnough && doc.reconcileState === "pending") {
      const refunded =
        doc.creditsCharged > 0
          ? await refundSocialPostCredits({
              userId: doc.creditUserId,
              projectId: doc.projectId,
              postId: doc.id,
              amount: doc.creditsCharged,
            })
          : false
      const updated: SocialPostDoc = {
        ...doc,
        status: "error",
        lastError: "bundle.social never received this post. The credits were returned.",
        ...(refunded ? { refundedAt: now() } : {}),
        reconcileState: "settled",
        updatedAt: now(),
      }
      await (await socialPostsCol()).updateOne(
        { id: doc.id },
        { $set: updateSet(updated as unknown as Record<string, unknown>) },
      )
      return updated
    }
    throw error
  }
}

export async function listSocialDrafts(scope: SocialScope): Promise<SocialDraftView[]> {
  const items = await (await contentItemsCol())
    .find({ projectId: scope.projectId, kind: "marketing_copy" })
    .sort({ updatedAt: -1 })
    .limit(50)
    .toArray()
  return items.map((item) => ({
    id: item.id,
    title: item.title,
    body: item.body,
    type: item.assetKind ?? item.template,
    createdAt: item.createdAt,
  }))
}

export async function socialWorkspaceSnapshot(scope: SocialScope): Promise<SocialWorkspaceSnapshot> {
  const configured = isBundleSocialConfigured()
  const enabled = isSocialPublishingEnabledForUser(scope.planOwnerId)
  const denial = await socialPublishDenial(scope.planOwnerId)
  const cost = await getSocialPostCost()
  const workspace = await findWorkspace(scope)
  if (!workspace) {
    return {
      configured,
      enabled,
      planIncluded: !denial,
      ...(denial ? { planMessage: denial.message } : {}),
      providerStatus: configured ? "ready" : "unconfigured",
      cost,
      accounts: [],
      posts: [],
    }
  }

  const workspaceId = workspaceIdOf(workspace)
  const [accounts, posts] = await Promise.all([
    (await socialAccountsCol()).find({ workspaceId }).sort({ platform: 1 }).toArray(),
    (await socialPostsCol()).find({ workspaceId }).sort({ createdAt: -1 }).limit(100).toArray(),
  ])
  return {
    configured,
    enabled,
    planIncluded: !denial,
    ...(denial ? { planMessage: denial.message } : {}),
    providerStatus: !configured
      ? "unconfigured"
      : workspace.status === "failed" || workspace.status === "delete_pending"
        ? "failed"
        : "ready",
    cost,
    accounts: accounts.map(toSocialAccountView),
    posts: posts.map(toSocialPostView),
  }
}

export function socialPostStatusLabel(status: SocialPostStatus): string {
  return status.replaceAll("_", " ")
}

export { viewStatusForProvider, logger }
