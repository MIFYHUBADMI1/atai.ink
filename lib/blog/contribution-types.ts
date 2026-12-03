/**
 * Customer blog contributions.
 *
 * A connected business buys a Growth Package, which carries post credits. Each
 * credit is spent on a post the founder writes in the Blog Studio and submits
 * for review. Nothing a founder writes is published without an editor
 * approving it, and the post lives in the *Atai* blog — that is what the
 * package sells.
 *
 * These types and the rules below are client-safe: the studio renders the same
 * reasons the server refuses on.
 */

import type { ObjectId } from "mongodb"

import type { BlogAuthor, BlogSeo } from "@/lib/blog/types"

export const CONTRIBUTION_STATUSES = ["draft", "in_review", "approved", "rejected", "withdrawn"] as const
export type ContributionStatus = (typeof CONTRIBUTION_STATUSES)[number]

export function isContributionStatus(value: unknown): value is ContributionStatus {
  return typeof value === "string" && (CONTRIBUTION_STATUSES as readonly string[]).includes(value)
}

export const CONTRIBUTION_STATUS_LABELS: Record<ContributionStatus, string> = {
  draft: "Draft",
  in_review: "In review",
  approved: "Published",
  rejected: "Needs changes",
  withdrawn: "Withdrawn",
}

/** A status the founder may still edit. A post in review is the editor's. */
export function isEditableContribution(status: ContributionStatus): boolean {
  return status === "draft" || status === "rejected"
}

export interface BlogContributionDoc {
  _id?: ObjectId
  id: string
  articleId: string
  businessId: string
  projectId: string
  userId: string
  purchaseId: string
  /** True once a post credit was spent — a resubmission never charges again. */
  creditCharged: boolean
  status: ContributionStatus
  /** Title at submit time, so the review queue can list a post cheaply. */
  titleCache: string
  /** Denormalised for the admin queue: who wrote it and for which business. */
  authorEmail: string
  businessName: string
  submittedAt: number | null
  reviewedAt: number | null
  reviewedBy: string | null
  /** The editor's reason when a post needs changes. */
  reviewNote: string | null
  createdAt: number
  updatedAt: number
}

/** The founder's list view. Never carries another member's article. */
export interface BlogContributionView {
  id: string
  articleId: string
  status: ContributionStatus
  title: string
  slug: string
  /** Editable fields, for the owner's editor. Never sent to another member. */
  description: string
  excerpt: string
  body: string
  category: string
  tags: string[]
  author: BlogAuthor
  featuredImage?: { url: string; alt: string }
  seo: BlogSeo
  words: number
  /** True once a post credit was spent — a resubmission never charges again. */
  creditCharged: boolean
  submittedAt: number | null
  reviewedAt: number | null
  reviewNote: string | null
  publicUrl: string | null
  createdAt: number
  updatedAt: number
}

/** The admin queue row: adds who wrote it and which business it came from. */
export interface BlogContributionQueueView extends BlogContributionView {
  businessId: string
  businessName: string
  authorEmail: string
}

export const MIN_CONTRIBUTION_WORDS = 150
export const MIN_CONTRIBUTION_DESCRIPTION = 20

/**
 * Everything that stops a draft from being submitted, in the order a founder
 * would fix it. Pure, so the studio can disable the button on the same facts
 * the server enforces.
 */
export function submissionBlockers(input: {
  title: string
  description: string
  body: string
  category: string
  words: number
  creditRemaining: number
}): string[] {
  const blockers: string[] = []
  if (input.title.trim().length < 8) blockers.push("Give the post a title of at least 8 characters.")
  if (input.description.trim().length < MIN_CONTRIBUTION_DESCRIPTION) {
    blockers.push("Write a description of at least 20 characters — it becomes the search snippet.")
  }
  if (!input.category.trim()) blockers.push("Choose the Atai blog category this post belongs to.")
  if (input.words < MIN_CONTRIBUTION_WORDS) {
    blockers.push(`Write at least ${MIN_CONTRIBUTION_WORDS} words (${input.words} so far).`)
  }
  if (input.creditRemaining <= 0) blockers.push("This package has no post credits left.")
  return blockers
}

/** The editorial declaration a founder accepts before the first submit. */
export const CONTRIBUTION_LICENCE =
  "I wrote this post (or have the right to publish it). By submitting it I license Atai to edit, host and publish it on the Atai blog, and I understand approval is at Atai's discretion."
