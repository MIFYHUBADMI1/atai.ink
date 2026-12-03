import { beforeEach, describe, expect, it, vi } from "vitest"

/**
 * Customer blog contributions, end to end against the real store.
 *
 * These tests drive the actual service on the in-memory Mongo mock, so the
 * behaviour that costs a founder money and decides what reaches the public
 * blog is pinned: the credit is spent once on submit, an editor's rejection
 * never charges again, a post in review is the editor's, and approval publishes
 * through the same path an admin article uses.
 */

vi.mock("server-only", () => ({}))

const { mongo, submitToIndexNow, announceArticle } = await vi.hoisted(async () => {
  const { createMongoMock } = await import("@/lib/blog/test-support/mongo-mock")
  return {
    mongo: createMongoMock(),
    submitToIndexNow: vi.fn(async () => ({ submitted: 1, ok: true })),
    announceArticle: vi.fn(async () => ({
      status: "sent" as const,
      recipients: 3,
      sentCount: 3,
      failedCount: 0,
      skippedCount: 0,
    })),
  }
})

vi.mock("@/lib/db/collections", () => ({
  blogArticlesCol: async () => mongo.collection("blog_articles"),
  blogCategoriesCol: async () => mongo.collection("blog_categories"),
  blogRedirectsCol: async () => mongo.collection("blog_redirects"),
  blogRevisionsCol: async () => mongo.collection("blog_revisions"),
  blogStatsCol: async () => mongo.collection("blog_stats"),
  blogNewsletterCol: async () => mongo.collection("blog_newsletter"),
  blogSettingsCol: async () => mongo.collection("blog_settings"),
  blogCampaignsCol: async () => mongo.collection("blog_campaigns"),
}))

vi.mock("@/lib/db/blog-contribution-collections", () => ({
  blogContributionsCol: async () => mongo.collection("blog_contributions"),
  ensureBlogContributionIndexes: async () => undefined,
}))

vi.mock("@/lib/db/growth-package-collections", () => ({
  growthPackagePurchasesCol: async () => mongo.collection("growth_package_purchases"),
  ensureGrowthPackageIndexes: async () => undefined,
}))

vi.mock("@/lib/blog/indexnow", () => ({ submitToIndexNow }))
vi.mock("@/lib/blog/newsletter", () => ({ announceArticle }))
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }))
vi.mock("@/lib/blog/legacy", () => ({ listBlogPosts: vi.fn(() => []) }))
vi.mock("@/lib/logging/logger", () => ({ logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() } }))

import {
  approveContribution,
  contributionEntitlements,
  createContributionDraft,
  hasSubmittedContribution,
  deleteContributionDraft,
  listContributionQueue,
  listContributionsForUser,
  rejectContribution,
  saveContributionDraft,
  submitContribution,
} from "@/lib/blog/contributions"
import { getAdminArticle } from "@/lib/blog/store"
import { MIN_CONTRIBUTION_WORDS } from "@/lib/blog/contribution-types"
import { AppError } from "@/lib/errors"

const BUSINESS = "biz_test"
const PROJECT = "proj_test"
const OWNER = "user_owner"
const OTHER = "user_other"

const body = (words = MIN_CONTRIBUTION_WORDS + 40) =>
  `## What we changed\n\n${Array.from({ length: words }, (_, index) => `word${index}`).join(" ")}`

const article = (overrides: Partial<Record<string, unknown>> = {}) => ({
  title: "How we doubled repeat orders",
  description: "One email, one segment, and a month of careful testing.",
  body: body(),
  category: "growth",
  tags: ["retention"],
  seo: {},
  ...overrides,
})

function seedPurchase(overrides: Record<string, unknown> = {}) {
  const doc = {
    id: "gpp_1",
    packageId: "pkg_seo",
    kind: "seo_visibility",
    packageName: "SEO & Visibility",
    businessId: BUSINESS,
    projectId: PROJECT,
    paidByUserId: OWNER,
    creditsPrice: 4000,
    blogPostCredits: 3,
    blogPostCreditsUsed: 0,
    blogPostCreditsRemaining: 3,
    expertPostIncluded: false,
    expertPostState: "delivered",
    status: "paid",
    createdAt: 1,
    updatedAt: 1,
    ...overrides,
  }
  mongo.collection("growth_package_purchases").insertOne(doc)
  return doc
}

function purchase() {
  return mongo.collection("growth_package_purchases").findOne({ id: "gpp_1" })
}

async function draft(overrides = {}) {
  return createContributionDraft({
    businessId: BUSINESS,
    projectId: PROJECT,
    userId: OWNER,
    authorEmail: "owner@example.com",
    businessName: "Northwind Coffee",
    article: article(overrides) as never,
  })
}

beforeEach(() => {
  mongo.reset()
  submitToIndexNow.mockClear()
  announceArticle.mockClear()
})

describe("entitlements", () => {
  it("counts only paid purchases and reports what is left", async () => {
    seedPurchase()
    seedPurchase({ id: "gpp_2", status: "refunded", blogPostCredits: 5 })
    const entitlements = await contributionEntitlements(BUSINESS)
    expect(entitlements).toMatchObject({
      postCreditsTotal: 3,
      postCreditsUsed: 0,
      postCreditsRemaining: 3,
      purchaseId: "gpp_1",
    })
  })

  it("reads a legacy row that predates the stored counter", async () => {
    seedPurchase({ blogPostCreditsUsed: 2, blogPostCreditsRemaining: undefined })
    const entitlements = await contributionEntitlements(BUSINESS)
    expect(entitlements.postCreditsRemaining).toBe(1)
  })

  it("spends from the newest paid purchase", async () => {
    seedPurchase({ createdAt: 1 })
    seedPurchase({ id: "gpp_2", createdAt: 5, blogPostCreditsRemaining: 2 })
    const entitlements = await contributionEntitlements(BUSINESS)
    expect(entitlements.purchaseId).toBe("gpp_2")
    expect(entitlements.postCreditsRemaining).toBe(5)
  })
})

describe("drafts", () => {
  it("creates a real article as a draft and charges nothing", async () => {
    seedPurchase()
    const view = await draft()

    expect(view.status).toBe("draft")
    expect(view.words).toBeGreaterThan(MIN_CONTRIBUTION_WORDS)
    expect(view.publicUrl).toBeNull()

    const stored = await getAdminArticle(view.articleId)
    expect(stored?.status).toBe("draft")
    expect(stored?.author.name).toBe("Northwind Coffee")
    expect((await purchase())?.blogPostCreditsRemaining).toBe(3)
  })

  it("refuses to start a post without a paid package", async () => {
    await expect(draft()).rejects.toMatchObject({ code: "VALIDATION", status: 402 })
  })

  it("retries a clashing title with a suffixed slug instead of losing the save", async () => {
    seedPurchase()
    const first = await draft()
    const second = await draft()
    expect(first.slug).not.toBe(second.slug)
  })

  it("saves edits to a draft without touching the credit", async () => {
    seedPurchase()
    const created = await draft()
    const saved = await saveContributionDraft({
      contributionId: created.id,
      userId: OWNER,
      article: article({ title: "A better title for the post" }) as never,
    })
    expect(saved.title).toBe("A better title for the post")
    expect((await purchase())?.blogPostCreditsRemaining).toBe(3)
  })

  it("hides another account's draft behind a 404", async () => {
    seedPurchase()
    const created = await draft()
    await expect(
      saveContributionDraft({ contributionId: created.id, userId: OTHER, article: article() as never }),
    ).rejects.toMatchObject({ code: "NOT_FOUND", status: 404 })
  })

  it("deletes only a draft that was never submitted", async () => {
    seedPurchase()
    const created = await draft()
    await deleteContributionDraft({ contributionId: created.id, userId: OWNER })
    expect(await getAdminArticle(created.articleId)).toBeNull()

    const again = await draft()
    await submitContribution({ contributionId: again.id, userId: OWNER })
    await expect(deleteContributionDraft({ contributionId: again.id, userId: OWNER })).rejects.toMatchObject({
      status: 409,
    })
  })
})

describe("submission", () => {
  it("refuses a post that is not ready and spends nothing", async () => {
    seedPurchase()
    const created = await draft({ body: "Too short." })
    await expect(submitContribution({ contributionId: created.id, userId: OWNER })).rejects.toMatchObject({
      status: 422,
    })
    expect((await purchase())?.blogPostCreditsRemaining).toBe(3)
  })

  it("spends exactly one credit and puts the post in the editor's queue", async () => {
    seedPurchase()
    const created = await draft()
    const submitted = await submitContribution({ contributionId: created.id, userId: OWNER })

    expect(submitted.status).toBe("in_review")
    expect(submitted.submittedAt).toBeTypeOf("number")
    expect((await purchase())?.blogPostCreditsRemaining).toBe(2)
    expect((await getAdminArticle(created.articleId))?.status).toBe("review")

    const queue = await listContributionQueue()
    expect(queue).toHaveLength(1)
    expect(queue[0]).toMatchObject({
      businessId: BUSINESS,
      businessName: "Northwind Coffee",
      authorEmail: "owner@example.com",
    })
  })

  it("refuses when the package has no credits left", async () => {
    seedPurchase({ blogPostCreditsUsed: 3, blogPostCreditsRemaining: 0 })
    const created = await draft()
    await expect(submitContribution({ contributionId: created.id, userId: OWNER })).rejects.toMatchObject({
      status: 422,
    })
    expect((await getAdminArticle(created.articleId))?.status).toBe("draft")
  })

  it("refuses a second submit while the post is with an editor", async () => {
    seedPurchase()
    const created = await draft()
    await submitContribution({ contributionId: created.id, userId: OWNER })
    await expect(submitContribution({ contributionId: created.id, userId: OWNER })).rejects.toMatchObject({
      status: 409,
    })
    expect((await purchase())?.blogPostCreditsRemaining).toBe(2)
  })
})

describe("editorial decisions", () => {
  it("publishes on approval through the one publish path", async () => {
    seedPurchase()
    const created = await draft()
    await submitContribution({ contributionId: created.id, userId: OWNER })

    const result = await approveContribution({ contributionId: created.id, adminId: "admin_1" })

    expect(result.contribution.status).toBe("approved")
    expect(result.contribution.publicUrl).toBe(`/blog/${created.slug}`)
    expect(result.article.status).toBe("published")
    expect(submitToIndexNow).toHaveBeenCalledWith([`/blog/${created.slug}`])
    expect(announceArticle).toHaveBeenCalledTimes(1)
    expect(await listContributionQueue()).toHaveLength(0)
  })

  it("sends a post back with a reason and charges nothing for the retry", async () => {
    seedPurchase()
    const created = await draft()
    await submitContribution({ contributionId: created.id, userId: OWNER })

    await expect(
      rejectContribution({ contributionId: created.id, adminId: "admin_1", note: "short" }),
    ).rejects.toMatchObject({ status: 422 })

    const rejected = await rejectContribution({
      contributionId: created.id,
      adminId: "admin_1",
      note: "Add one concrete number to the results section.",
    })
    expect(rejected.status).toBe("rejected")
    expect(rejected.reviewNote).toContain("concrete number")
    expect((await getAdminArticle(created.articleId))?.status).toBe("draft")

    const saved = await saveContributionDraft({
      contributionId: created.id,
      userId: OWNER,
      article: article({ title: "How we doubled repeat orders, with numbers" }) as never,
    })
    // The post stays in "needs changes" so the editor's note stays visible
    // until it is submitted again.
    expect(saved.status).toBe("rejected")
    expect(saved.reviewNote).toContain("concrete number")

    const resubmitted = await submitContribution({ contributionId: created.id, userId: OWNER })
    expect(resubmitted.status).toBe("in_review")
    // The first submit paid; the retry is free.
    expect((await purchase())?.blogPostCreditsRemaining).toBe(2)
  })

  it("refuses to approve something that is not in review", async () => {
    seedPurchase()
    const created = await draft()
    await expect(approveContribution({ contributionId: created.id, adminId: "admin_1" })).rejects.toMatchObject({
      status: 409,
    })
  })

  it("refuses to review a post that does not exist", async () => {
    await expect(
      rejectContribution({ contributionId: "bct_missing", adminId: "admin_1", note: "A perfectly long reason." }),
    ).rejects.toBeInstanceOf(AppError)
  })
})

describe("roadmap evidence", () => {
  it("counts a submitted post, but never a draft nobody finished", async () => {
    seedPurchase()
    const created = await draft()

    expect(await hasSubmittedContribution(BUSINESS)).toBe(false)

    await submitContribution({ contributionId: created.id, userId: OWNER })
    expect(await hasSubmittedContribution(BUSINESS)).toBe(true)
  })

  it("does not let another business's post complete this one's step", async () => {
    seedPurchase()
    const created = await draft()
    await submitContribution({ contributionId: created.id, userId: OWNER })

    expect(await hasSubmittedContribution("biz_other")).toBe(false)
  })
})

describe("the founder's list", () => {
  it("returns only this business and this account, newest first", async () => {
    seedPurchase()
    const first = await draft()
    const second = await draft({ title: "A second post about pricing" })

    // Two saves in the same millisecond tie on `createdAt`; give them a
    // distinct order so the sort is what is being tested.
    const contributions = mongo.collection("blog_contributions")
    await contributions.updateOne({ id: first.id }, { $set: { createdAt: 1_000 } })
    await contributions.updateOne({ id: second.id }, { $set: { createdAt: 2_000 } })

    const rows = await listContributionsForUser({ businessId: BUSINESS, userId: OWNER })
    expect(rows.map((row) => row.id)).toEqual([second.id, first.id])

    expect(await listContributionsForUser({ businessId: BUSINESS, userId: OTHER })).toEqual([])
    expect(await listContributionsForUser({ businessId: "biz_other", userId: OWNER })).toEqual([])
  })

  it("carries the editable fields so the editor opens on the saved post", async () => {
    seedPurchase()
    const created = await draft()
    const [row] = await listContributionsForUser({ businessId: BUSINESS, userId: OWNER })
    expect(row.body).toContain("word0")
    expect(row.description).toContain("One email")
    expect(row.excerpt).toContain("One email")
    expect(row.category).toBe("growth")
    expect(row.author.name).toBe("Northwind Coffee")
    expect(row.author.role).toBe("Founder")
    expect(row.seo).toEqual({})
    expect(row.creditCharged).toBe(false)
    expect(row.id).toBe(created.id)
  })

  it("keeps a founder-supplied byline", async () => {
    seedPurchase()
    const view = await draft({
      author: { name: "Ada Lovelace", role: "Founder", bio: "Runs Northwind Coffee." },
    })

    expect(view.author.name).toBe("Ada Lovelace")
    expect(view.author.bio).toBe("Runs Northwind Coffee.")
  })
})
