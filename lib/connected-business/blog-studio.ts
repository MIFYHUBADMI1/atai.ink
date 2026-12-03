import "server-only"

import { requireBusinessAccess } from "@/lib/business/access"
import { userActor, type Actor } from "@/lib/business/permissions"
import { resolveBusinessAnchor } from "@/lib/connected-business/anchor"
import { publicCategories } from "@/lib/blog/store"
import {
  approveContribution,
  auditContribution,
  contributionEntitlements,
  createContributionDraft,
  deleteContributionDraft,
  listContributionQueue,
  listContributionsForUser,
  rejectContribution,
  saveContributionDraft,
  submitContribution,
  type ContributionEntitlements,
  type CustomerArticleInput,
} from "@/lib/blog/contributions"
import type { BlogContributionQueueView, BlogContributionView } from "@/lib/blog/contribution-types"

/**
 * The Blog Studio, addressed by business.
 *
 * `lib/blog` knows nothing about connected businesses; this module is the
 * bridge — the same shape as `lib/connected-business/growth-packages.ts`.
 * Authorisation is membership (`content.write`), the post belongs to the
 * member who wrote it, and the anchor project id never reaches the browser.
 */

export interface BlogStudioSnapshot {
  contributions: BlogContributionView[]
  entitlements: ContributionEntitlements
  categories: { slug: string; name: string }[]
}

async function studioDeps(businessId: string, actor: Actor, write: boolean) {
  const access = await requireBusinessAccess({
    businessId,
    actor,
    permission: "content.write",
  })
  const anchor = await resolveBusinessAnchor({ businessId, actor, permission: write ? "content.write" : "business.read" })
  return { business: access.business, projectId: anchor.projectId }
}

export async function blogStudioSnapshot(input: {
  businessId: string
  userId: string
}): Promise<BlogStudioSnapshot> {
  const actor = userActor(input.userId)
  await studioDeps(input.businessId, actor, false)
  const [contributions, entitlements, categories] = await Promise.all([
    listContributionsForUser({ businessId: input.businessId, userId: input.userId }),
    contributionEntitlements(input.businessId),
    publicCategories(),
  ])
  return {
    contributions,
    entitlements,
    categories: categories.map((category) => ({ slug: category.slug, name: category.name })),
  }
}

export async function createBusinessContribution(input: {
  businessId: string
  userId: string
  authorEmail: string
  article: CustomerArticleInput
}): Promise<BlogContributionView> {
  const actor = userActor(input.userId)
  const { business, projectId } = await studioDeps(input.businessId, actor, true)
  return createContributionDraft({
    businessId: input.businessId,
    projectId,
    userId: input.userId,
    authorEmail: input.authorEmail,
    businessName: business.name,
    article: input.article,
  })
}

export async function saveBusinessContribution(input: {
  businessId: string
  userId: string
  contributionId: string
  article: CustomerArticleInput
}): Promise<BlogContributionView> {
  await studioDeps(input.businessId, userActor(input.userId), true)
  return saveContributionDraft({
    contributionId: input.contributionId,
    userId: input.userId,
    article: input.article,
  })
}

export async function submitBusinessContribution(input: {
  businessId: string
  userId: string
  contributionId: string
}): Promise<BlogContributionView> {
  await studioDeps(input.businessId, userActor(input.userId), true)
  return submitContribution({ contributionId: input.contributionId, userId: input.userId })
}

export async function deleteBusinessContribution(input: {
  businessId: string
  userId: string
  contributionId: string
}): Promise<void> {
  await studioDeps(input.businessId, userActor(input.userId), true)
  await deleteContributionDraft({ contributionId: input.contributionId, userId: input.userId })
}

export async function auditBusinessContribution(input: {
  businessId: string
  userId: string
  contributionId: string
}) {
  await studioDeps(input.businessId, userActor(input.userId), false)
  return auditContribution({
    contributionId: input.contributionId,
    businessId: input.businessId,
    userId: input.userId,
  })
}

export async function reviewQueue(): Promise<BlogContributionQueueView[]> {
  return listContributionQueue()
}

export async function reviewContribution(input: {
  contributionId: string
  adminId: string
  action: "approve" | "reject"
  note?: string
}) {
  if (input.action === "approve") {
    return approveContribution({ contributionId: input.contributionId, adminId: input.adminId })
  }
  const contribution = await rejectContribution({
    contributionId: input.contributionId,
    adminId: input.adminId,
    note: input.note ?? "",
  })
  return { contribution }
}
