import type { Db } from "mongodb"

import { getDb } from "./mongodb"
import type { BlogContributionDoc } from "@/lib/blog/contribution-types"

/**
 * Contribution collection and indexes — its own module, same idempotent
 * one-shot build as the other feature collections.
 */

const globalForBlogContributionDb = globalThis as unknown as {
  __ataiBlogContributionDb?: Db
  __ataiBlogContributionIndexesPromise?: Promise<void>
  __ataiBlogContributionIndexesReady?: boolean
  __ataiBlogContributionIndexesRetryAt?: number
}

async function getContributionDb(): Promise<Db> {
  if (!globalForBlogContributionDb.__ataiBlogContributionDb) {
    globalForBlogContributionDb.__ataiBlogContributionDb = await getDb()
  }
  return globalForBlogContributionDb.__ataiBlogContributionDb
}

export async function blogContributionsCol() {
  return (await getContributionDb()).collection<BlogContributionDoc>("blog_contributions")
}

const INDEX_RETRY_COOLDOWN_MS = 60_000

export async function ensureBlogContributionIndexes(): Promise<void> {
  if (globalForBlogContributionDb.__ataiBlogContributionIndexesReady) return
  if (globalForBlogContributionDb.__ataiBlogContributionIndexesPromise) {
    return globalForBlogContributionDb.__ataiBlogContributionIndexesPromise
  }
  if (
    globalForBlogContributionDb.__ataiBlogContributionIndexesRetryAt &&
    Date.now() < globalForBlogContributionDb.__ataiBlogContributionIndexesRetryAt
  ) {
    return
  }

  globalForBlogContributionDb.__ataiBlogContributionIndexesPromise = runEnsureIndexes()
    .then(() => {
      globalForBlogContributionDb.__ataiBlogContributionIndexesReady = true
    })
    .catch((error) => {
      console.error("[atai] ensureBlogContributionIndexes: failed", error)
      globalForBlogContributionDb.__ataiBlogContributionIndexesRetryAt = Date.now() + INDEX_RETRY_COOLDOWN_MS
    })
    .finally(() => {
      globalForBlogContributionDb.__ataiBlogContributionIndexesPromise = undefined
    })
  return globalForBlogContributionDb.__ataiBlogContributionIndexesPromise
}

async function runEnsureIndexes(): Promise<void> {
  const db = await getContributionDb()
  await Promise.all([
    // One contribution per article: the article is the post, the contribution
    // is its editorial state, so two rows would mean two states for one post.
    db
      .collection("blog_contributions")
      .createIndex({ articleId: 1 }, { unique: true, name: "blog_contribution_article_unique" }),
    db
      .collection("blog_contributions")
      .createIndex({ businessId: 1, createdAt: -1 }, { name: "blog_contribution_business_created" }),
    db
      .collection("blog_contributions")
      .createIndex({ status: 1, submittedAt: 1 }, { name: "blog_contribution_review_queue" }),
  ])
}
