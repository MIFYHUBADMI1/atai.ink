import { describe, expect, it, vi } from "vitest"
import { renderToStaticMarkup } from "react-dom/server"

import { BlogStudio } from "./blog-studio"
import type { BlogStudioSnapshot } from "@/lib/connected-business/blog-studio"
import type { BlogContributionView } from "@/lib/blog/contribution-types"

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }) }))

/**
 * The studio's contract with the founder: no package means no studio, a post
 * with an editor cannot be edited or deleted, and the credit counter is the
 * number the submit route will spend.
 */

const contribution = (overrides: Partial<BlogContributionView> = {}): BlogContributionView => ({
  id: "bct_1",
  articleId: "art_1",
  businessId: "biz_1",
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

const snapshot = (overrides: Partial<BlogStudioSnapshot> = {}): BlogStudioSnapshot => ({
  entitlements: {
    postCreditsTotal: 3,
    postCreditsUsed: 1,
    postCreditsRemaining: 2,
    purchaseId: "gpp_1",
    packageName: "SEO & Visibility",
  },
  contributions: [contribution()],
  categories: [{ slug: "growth", name: "Growth" }],
  ...overrides,
})

describe("BlogStudio", () => {
  it("locks the studio when no growth package has been bought", () => {
    const html = renderToStaticMarkup(
      <BlogStudio
        businessId="biz_1"
        blogSiteUrl="https://atai.ink"
        initial={snapshot({
          entitlements: {
            postCreditsTotal: 0,
            postCreditsUsed: 0,
            postCreditsRemaining: 0,
            purchaseId: null,
            packageName: null,
          },
          contributions: [],
        })}
      />,
    )
    expect(html).toContain("comes with a Growth Package")
    expect(html).not.toContain("New post")
  })

  it("shows the credits the submit route will spend", () => {
    const html = renderToStaticMarkup(<BlogStudio businessId="biz_1" blogSiteUrl="https://atai.ink" initial={snapshot()} />)
    expect(html).toContain("2</span> of")
    expect(html).toContain("post credits left")
  })

  it("lists a draft with its title and status", () => {
    const html = renderToStaticMarkup(<BlogStudio businessId="biz_1" blogSiteUrl="https://atai.ink" initial={snapshot()} />)
    expect(html).toContain("How we doubled repeat orders")
    expect(html).toContain("Draft")
  })

  it("shows a post in review as the editor's, with no delete control", () => {
    const html = renderToStaticMarkup(
      <BlogStudio
        businessId="biz_1"
        blogSiteUrl="https://atai.ink"
        initial={snapshot({
          contributions: [contribution({ status: "in_review", creditCharged: true, submittedAt: 2 })],
        })}
      />,
    )
    expect(html).toContain("In review")
    expect(html).not.toContain("Delete")
  })

  it("offers the writing playbook for download", () => {
    const html = renderToStaticMarkup(<BlogStudio businessId="biz_1" blogSiteUrl="https://atai.ink" initial={snapshot()} />)
    expect(html).toContain("Writing playbook")
    expect(html).toContain("/blog/writing-playbook.md")
  })

  it("shows the editor's reason on a post that was sent back", () => {
    const html = renderToStaticMarkup(
      <BlogStudio
        businessId="biz_1"
        blogSiteUrl="https://atai.ink"
        initial={snapshot({
          contributions: [
            contribution({
              status: "rejected",
              creditCharged: true,
              reviewNote: "Add one concrete number to the results section.",
            }),
          ],
        })}
      />,
    )
    expect(html).toContain("Add one concrete number")
  })
})
