import "server-only"

import { z } from "zod"

import { blogContributionsCol, ensureBlogContributionIndexes } from "@/lib/db/blog-contribution-collections"
import { growthPackagePurchasesCol, ensureGrowthPackageIndexes } from "@/lib/db/growth-package-collections"
import { blogArticleInputSchema } from "@/lib/blog/admin-schema"
import {
  auditOne,
  createArticle,
  deleteArticle,
  getAdminArticle,
  setArticleStatus,
  updateArticle,
} from "@/lib/blog/store"
import { todayIso, wordCount } from "@/lib/blog/content"
import { publishArticle } from "@/lib/blog/publish"
import { AppError } from "@/lib/errors"
import { cryptoId } from "@/lib/store/id"
import {
  isEditableContribution,
  submissionBlockers,
  type BlogContributionDoc,
  type BlogContributionQueueView,
  type BlogContributionView,
  type ContributionStatus,
} from "@/lib/blog/contribution-types"
import type { BlogArticleDoc, BlogArticleInput } from "@/lib/blog/types"

/**
 * The customer Blog Studio, server side.
 *
 * The post is a real Atai blog article (so publishing, redirects, revisions,
 * search and the newsletter need no parallel implementation); the contribution
 * row is its editorial state and its link to the business that paid for it.
 * A founder can only ever touch their own contribution, and only while it is
 * editable — a post in review belongs to the editor.
 */

export const customerArticleSchema = blogArticleInputSchema
  .pick({
    title: true,
    slug: true,
    description: true,
    excerpt: true,
    body: true,
    category: true,
    tags: true,
    featuredImage: true,
    seo: true,
  })
  .extend({
    // The byline defaults to the business name; a founder may still set it.
    author: blogArticleInputSchema.shape.author.optional(),
  })

export type CustomerArticleInput = z.infer<typeof customerArticleSchema>

function articleMeta(doc: BlogArticleDoc): { slug: string; words: number; title: string } {
  return { slug: doc.slug, words: wordCount(doc.body), title: doc.title }
}

function contributionView(contribution: BlogContributionDoc, article: BlogArticleDoc | null): BlogContributionView {
  const meta = article ? articleMeta(article) : { slug: "", words: 0, title: contribution.titleCache }
  return {
    id: contribution.id,
    articleId: contribution.articleId,
    status: contribution.status,
    title: meta.title,
    slug: meta.slug,
    description: article?.description ?? "",
    excerpt: article?.excerpt ?? "",
    body: article?.body ?? "",
    category: article?.category ?? "",
    tags: article?.tags ?? [],
    author: article?.author ?? { name: contribution.businessName, role: "Founder" },
    featuredImage: article?.featuredImage,
    seo: article?.seo ?? {},
    words: meta.words,
    creditCharged: contribution.creditCharged,
    submittedAt: contribution.submittedAt,
    reviewedAt: contribution.reviewedAt,
    reviewNote: contribution.reviewNote,
    publicUrl: contribution.status === "approved" && meta.slug ? `/blog/${meta.slug}` : null,
    createdAt: contribution.createdAt,
    updatedAt: contribution.updatedAt,
  }
}

/** A stored article as the editable input `updateArticle` expects. */
function articleInput(doc: BlogArticleDoc): BlogArticleInput {
  return {
    slug: doc.slug,
    title: doc.title,
    description: doc.description,
    excerpt: doc.excerpt,
    body: doc.body,
    category: doc.category,
    tags: doc.tags,
    author: doc.author,
    competitor: doc.competitor,
    comparison: doc.comparison,
    featuredImage: doc.featuredImage,
    seo: doc.seo,
    status: doc.status,
    featured: doc.featured,
    relatedSlugs: doc.relatedSlugs,
    publishedAt: doc.publishedAt,
    scheduledFor: doc.scheduledFor,
  }
}

async function findContribution(contributionId: string): Promise<BlogContributionDoc> {
  const found = await (await blogContributionsCol()).findOne({ id: contributionId })
  if (!found) throw new AppError("NOT_FOUND", "That post was not found.", 404)
  return found
}

/** One write, then the row as it now stands — the same read-back the store uses. */
async function patchContribution(
  id: string,
  set: Partial<BlogContributionDoc>,
): Promise<BlogContributionDoc> {
  const col = await blogContributionsCol()
  await col.updateOne({ id }, { $set: { ...set, updatedAt: Date.now() } })
  return findContribution(id)
}

/** Ownership is checked here, not in the route: one rule, one place. */
function assertOwned(contribution: BlogContributionDoc, userId: string) {
  if (contribution.userId !== userId) throw new AppError("NOT_FOUND", "That post was not found.", 404)
}

function assertEditable(contribution: BlogContributionDoc) {
  if (!isEditableContribution(contribution.status)) {
    throw new AppError(
      "VALIDATION",
      contribution.status === "in_review"
        ? "This post is with an editor. You can edit it again if it comes back with changes."
        : "This post can no longer be edited.",
      409,
    )
  }
}

export interface ContributionEntitlements {
  postCreditsTotal: number
  postCreditsUsed: number
  postCreditsRemaining: number
  purchaseId: string | null
}

/** The credit maths for one business, read from the paid purchase rows. */
export async function contributionEntitlements(businessId: string): Promise<ContributionEntitlements> {
  await ensureGrowthPackageIndexes()
  const purchases = await (await growthPackagePurchasesCol())
    .find({ businessId, status: "paid", kind: "seo_visibility" })
    .toArray()
  const postCreditsTotal = purchases.reduce((sum, purchase) => sum + purchase.blogPostCredits, 0)
  const postCreditsUsed = purchases.reduce((sum, purchase) => sum + purchase.blogPostCreditsUsed, 0)
  const postCreditsRemaining = purchases.reduce(
    (sum, purchase) =>
      sum + (purchase.blogPostCreditsRemaining ?? Math.max(0, purchase.blogPostCredits - purchase.blogPostCreditsUsed)),
    0,
  )
  return {
    postCreditsTotal,
    postCreditsUsed,
    postCreditsRemaining: Math.max(0, postCreditsRemaining),
    // The newest paid purchase is where the next credit is spent from.
    purchaseId: purchases.sort((a, b) => b.createdAt - a.createdAt)[0]?.id ?? null,
  }
}

export async function createContributionDraft(input: {
  businessId: string
  projectId: string
  userId: string
  authorEmail: string
  businessName: string
  article: CustomerArticleInput
}): Promise<BlogContributionView> {
  await ensureBlogContributionIndexes()
  const entitlements = await contributionEntitlements(input.businessId)
  if (!entitlements.purchaseId) {
    throw new AppError("VALIDATION", "Buy a Growth Package before writing a post for the Atai blog.", 402)
  }

  const article = await createArticleWithSlugFallback(input.article, input.userId, input.businessName)
  const now = Date.now()
  const contribution: BlogContributionDoc = {
    id: `bct_${cryptoId()}`,
    articleId: article.id,
    businessId: input.businessId,
    projectId: input.projectId,
    userId: input.userId,
    purchaseId: entitlements.purchaseId,
    creditCharged: false,
    status: "draft",
    titleCache: article.title,
    authorEmail: input.authorEmail,
    businessName: input.businessName,
    submittedAt: null,
    reviewedAt: null,
    reviewedBy: null,
    reviewNote: null,
    createdAt: now,
    updatedAt: now,
  }
  await (await blogContributionsCol()).insertOne(contribution)
  return contributionView(contribution, article)
}

const MAX_SLUG_ATTEMPTS = 3

/**
 * A founder cannot invent the same title as an existing article. The first
 * clash retries with a short suffix instead of failing a save the writer has
 * already done the work for.
 */
async function createArticleWithSlugFallback(
  input: CustomerArticleInput,
  userId: string,
  businessName: string,
): Promise<BlogArticleDoc> {
  const base: BlogArticleInput = {
    title: input.title,
    slug: input.slug ?? "",
    description: input.description,
    excerpt: input.excerpt ?? input.description.slice(0, 200),
    body: input.body ?? "",
    category: input.category,
    tags: input.tags ?? [],
    author: input.author ?? { name: businessName, role: "Founder" },
    featured: false,
    relatedSlugs: [],
    seo: input.seo ?? {},
    featuredImage: input.featuredImage,
    status: "draft",
    publishedAt: todayIso(),
  }
  const slug = base.slug?.trim() ? base.slug.trim() : slugFromTitle(input.title)
  for (let attempt = 0; attempt < MAX_SLUG_ATTEMPTS; attempt += 1) {
    try {
      return await createArticle({ ...base, slug: attempt === 0 ? slug : `${slug}-${cryptoId().slice(0, 6)}` }, userId)
    } catch (error) {
      const clash = error instanceof AppError && error.status === 409
      if (!clash || attempt === MAX_SLUG_ATTEMPTS - 1) throw error
    }
  }
  throw new AppError("VALIDATION", "That title is already used by another post. Change the title slightly.", 409)
}

function slugFromTitle(title: string): string {
  return title
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 120)
}

export async function saveContributionDraft(input: {
  contributionId: string
  userId: string
  article: CustomerArticleInput
}): Promise<BlogContributionView> {
  const contribution = await findContribution(input.contributionId)
  assertOwned(contribution, input.userId)
  assertEditable(contribution)

  const existing = await getAdminArticle(contribution.articleId)
  if (!existing) throw new AppError("NOT_FOUND", "That post was not found.", 404)
  const next: BlogArticleInput = {
    ...articleInput(existing),
    title: input.article.title,
    slug: input.article.slug ?? existing.slug,
    description: input.article.description,
    excerpt: input.article.excerpt ?? input.article.description.slice(0, 200),
    body: input.article.body ?? "",
    category: input.article.category,
    tags: input.article.tags ?? [],
    author: input.article.author ?? existing.author,
    seo: input.article.seo ?? {},
    featuredImage: input.article.featuredImage,
    status: "draft",
  }
  const updated = await updateArticle(contribution.articleId, next, input.userId)
  const row = await patchContribution(contribution.id, { titleCache: updated.title })
  return contributionView(row, updated)
}

/**
 * Submitting is the billable event.
 *
 * The credit is spent on the first submit only: an editor asking for changes
 * must not cost the founder a second credit to try again.
 */
export async function submitContribution(input: {
  contributionId: string
  userId: string
}): Promise<BlogContributionView> {
  const contribution = await findContribution(input.contributionId)
  assertOwned(contribution, input.userId)
  assertEditable(contribution)

  const article = await getAdminArticle(contribution.articleId)
  if (!article) throw new AppError("NOT_FOUND", "That post was not found.", 404)

  const entitlements = await contributionEntitlements(contribution.businessId)
  const blockers = submissionBlockers({
    title: article.title,
    description: article.description,
    body: article.body,
    category: article.category,
    words: wordCount(article.body),
    creditRemaining: contribution.creditCharged ? 1 : entitlements.postCreditsRemaining,
  })
  if (blockers.length > 0) throw new AppError("VALIDATION", blockers.join(" "), 422)

  if (!contribution.creditCharged) {
    const spent = await spendPostCredit(contribution.purchaseId)
    if (!spent) {
      throw new AppError("VALIDATION", "This package has no post credits left.", 402)
    }
  }

  await setArticleStatus(contribution.articleId, "review", input.userId)
  const updated = await patchContribution(contribution.id, {
    status: "in_review" satisfies ContributionStatus,
    creditCharged: true,
    titleCache: article.title,
    submittedAt: Date.now(),
    reviewNote: null,
    reviewedAt: null,
    reviewedBy: null,
  })
  return contributionView(updated, article)
}

/** Atomic: the guard is part of the write, so two tabs cannot spend one credit. */
async function spendPostCredit(purchaseId: string): Promise<boolean> {
  const result = await (await growthPackagePurchasesCol()).updateOne(
    { id: purchaseId, status: "paid", blogPostCreditsRemaining: { $gt: 0 } },
    { $inc: { blogPostCreditsUsed: 1, blogPostCreditsRemaining: -1 }, $set: { updatedAt: Date.now() } },
  )
  return result.modifiedCount === 1
}

/** The admin audit, scoped to the owner's own draft. It reads the stored
 * article, so unsaved edits are not audited. */
export async function auditContribution(input: {
  contributionId: string
  businessId: string
  userId: string
}) {
  const contribution = await findContribution(input.contributionId)
  assertOwned(contribution, input.userId)
  if (contribution.businessId !== input.businessId) {
    throw new AppError("NOT_FOUND", "That post was not found.", 404)
  }
  return auditOne(contribution.articleId)
}

export async function deleteContributionDraft(input: {
  contributionId: string
  userId: string
}): Promise<void> {
  const contribution = await findContribution(input.contributionId)
  assertOwned(contribution, input.userId)
  if (contribution.status !== "draft") {
    throw new AppError("VALIDATION", "Only a draft that has never been submitted can be deleted.", 409)
  }
  await deleteArticle(contribution.articleId)
  await (await blogContributionsCol()).deleteOne({ id: contribution.id })
}

export async function listContributionsForUser(input: {
  businessId: string
  userId: string
}): Promise<BlogContributionView[]> {
  await ensureBlogContributionIndexes()
  const rows = await (await blogContributionsCol())
    .find({ businessId: input.businessId, userId: input.userId })
    .sort({ createdAt: -1 })
    .toArray()
  const articles = await Promise.all(rows.map((row) => getAdminArticle(row.articleId)))
  return rows.map((row, index) => contributionView(row, articles[index]))
}

/**
 * True when this business has a post with an editor or on the blog.
 *
 * The onboarding roadmap needs evidence the founder finished a post, not that
 * they opened a draft — a draft nobody submitted is not published work.
 */
export async function hasSubmittedContribution(businessId: string): Promise<boolean> {
  await ensureBlogContributionIndexes()
  const row = await (await blogContributionsCol()).findOne({
    businessId,
    status: { $in: ["in_review", "approved"] },
  })
  return row !== null
}

export async function listContributionQueue(): Promise<BlogContributionQueueView[]> {
  await ensureBlogContributionIndexes()
  const rows = await (await blogContributionsCol())
    .find({ status: "in_review" })
    .sort({ submittedAt: 1 })
    .toArray()
  const articles = await Promise.all(rows.map((row) => getAdminArticle(row.articleId)))
  return rows.map((row, index) => ({
    ...contributionView(row, articles[index]),
    businessId: row.businessId,
    businessName: row.businessName,
    authorEmail: row.authorEmail,
  }))
}

/** Approving publishes through the one publish path — never a second one. */
export async function approveContribution(input: { contributionId: string; adminId: string }) {
  const contribution = await findContribution(input.contributionId)
  if (contribution.status !== "in_review") {
    throw new AppError("VALIDATION", "Only a post in review can be approved.", 409)
  }
  const published = await publishArticle(contribution.articleId, input.adminId)
  const updated = await patchContribution(contribution.id, {
    status: "approved" satisfies ContributionStatus,
    reviewedAt: Date.now(),
    reviewedBy: input.adminId,
    reviewNote: null,
  })
  return {
    contribution: contributionView(updated, published.article),
    article: published.article,
    indexing: published.indexing,
    announcement: published.announcement,
  }
}

/** Rejecting returns the post to the founder's draft, never deletes it. */
export async function rejectContribution(input: {
  contributionId: string
  adminId: string
  note: string
}): Promise<BlogContributionView> {
  const contribution = await findContribution(input.contributionId)
  if (contribution.status !== "in_review") {
    throw new AppError("VALIDATION", "Only a post in review can be sent back.", 409)
  }
  const note = input.note.trim()
  if (note.length < 10) {
    throw new AppError("VALIDATION", "Tell the founder what to change (at least 10 characters).", 422)
  }
  await setArticleStatus(contribution.articleId, "unpublish", input.adminId)
  const updated = await patchContribution(contribution.id, {
    status: "rejected" satisfies ContributionStatus,
    reviewedAt: Date.now(),
    reviewedBy: input.adminId,
    reviewNote: note,
  })
  const article = await getAdminArticle(contribution.articleId)
  return contributionView(updated, article)
}
