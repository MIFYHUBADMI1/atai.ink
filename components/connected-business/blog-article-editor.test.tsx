import { describe, expect, it } from "vitest"
import { renderToStaticMarkup } from "react-dom/server"

import { BlogArticleEditor } from "./blog-article-editor"
import type { BlogContributionView } from "@/lib/blog/contribution-types"

/**
 * The founder's editor carries the admin studio's writing tools, but the only
 * publishing-adjacent actions are a draft save and a review submission.
 */

const contribution = (overrides: Partial<BlogContributionView> = {}): BlogContributionView => ({
  id: "bct_1",
  articleId: "art_1",
  status: "draft",
  title: "How we doubled repeat orders",
  slug: "how-we-doubled-repeat-orders",
  description: "One email, one segment, a month of testing.",
  excerpt: "",
  body: "word ".repeat(200),
  category: "growth",
  tags: ["retention"],
  author: { name: "Northwind Coffee", role: "Founder" },
  seo: {},
  words: 200,
  creditCharged: false,
  submittedAt: null,
  reviewedAt: null,
  reviewNote: null,
  publicUrl: null,
  createdAt: 1,
  updatedAt: 1,
  ...overrides,
})

function render(value: BlogContributionView | null = null) {
  return renderToStaticMarkup(
    <BlogArticleEditor
      businessId="biz_1"
      contribution={value}
      categories={[{ slug: "growth", name: "Growth" }]}
      businessName="Northwind Coffee"
      blogSiteUrl="https://atai.ink"
      creditRemaining={2}
      onSaved={() => undefined}
      onClose={() => undefined}
    />,
  )
}

describe("BlogArticleEditor", () => {
  it("offers the admin writing tools but only draft and review actions", () => {
    const html = render()

    expect(html).toContain("Save draft")
    expect(html).toContain("Submit for review")
    expect(html).toContain("Preview")
    expect(html).toContain("SEO")
    expect(html).toContain("Audit")
    expect(html).toContain("Review")
    expect(html).toContain("Publishing is an editor")
    expect(html).not.toContain("Schedule publication")
    expect(html).not.toContain(">Publish<")
    expect(html).not.toContain("Send to review")
    expect(html).toContain("Writing playbook")
    expect(html).toContain("/blog/writing-playbook.md")
  })

  it("is read only while an editor holds the post", () => {
    const html = render(contribution({ status: "in_review", creditCharged: true }))

    expect(html).toContain("This post is with an editor")
    expect(html).toContain("Read only")
    expect(html).not.toContain("Submit for review")
  })

  it("shows the editor's note on a post that was sent back", () => {
    const html = render(
      contribution({
        status: "rejected",
        creditCharged: true,
        reviewNote: "Add one concrete number to the results section.",
      }),
    )

    expect(html).toContain("Add one concrete number")
    expect(html).toContain("Edit post")
  })
})
