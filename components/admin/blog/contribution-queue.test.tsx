import { describe, expect, it } from "vitest"
import { renderToStaticMarkup } from "react-dom/server"

import { ContributionQueue } from "./contribution-queue"
import type { BlogContributionQueueView } from "@/lib/blog/contribution-types"

/**
 * The editor's queue is the only place a founder's post is approved, so the
 * row has to say who wrote it, what it costs them to change, and that sending
 * it back is not a delete.
 */

const row = (overrides: Partial<BlogContributionQueueView> = {}): BlogContributionQueueView => ({
  id: "bct_1",
  articleId: "art_1",
  status: "in_review",
  title: "How we doubled repeat orders",
  slug: "how-we-doubled-repeat-orders",
  description: "One email, one segment, a month of testing.",
  body: "word ".repeat(320),
  category: "growth",
  tags: ["retention"],
  words: 320,
  submittedAt: 2,
  reviewedAt: null,
  reviewNote: null,
  publicUrl: null,
  createdAt: 1,
  updatedAt: 2,
  businessId: "biz_1",
  businessName: "Northwind Coffee",
  authorEmail: "founder@northwind.coffee",
  ...overrides,
})

describe("ContributionQueue", () => {
  it("says the queue is empty rather than showing nothing", () => {
    const html = renderToStaticMarkup(<ContributionQueue initial={[]} />)
    expect(html).toContain("Nothing is waiting for review")
    expect(html).toContain("Posts founders submit from the Blog Studio appear here")
  })

  it("names the business, the author and the post", () => {
    const html = renderToStaticMarkup(<ContributionQueue initial={[row()]} />)
    expect(html).toContain("Northwind Coffee")
    expect(html).toContain("founder@northwind.coffee")
    expect(html).toContain("How we doubled repeat orders")
    expect(html).toContain("320")
  })

  it("offers approval and a reason to send the post back", () => {
    const html = renderToStaticMarkup(<ContributionQueue initial={[row()]} />)
    expect(html).toContain("Approve &amp; publish")
    expect(html).toContain("Send back for changes")
    expect(html).toContain('placeholder="What needs to change? The founder sees this word for word."')
  })

  it("keeps send-back disabled until the editor writes a reason", () => {
    const html = renderToStaticMarkup(<ContributionQueue initial={[row()]} />)
    expect(html).toContain("Write a reason before sending it back.")
    expect(html).toContain('disabled=""')
  })
})
