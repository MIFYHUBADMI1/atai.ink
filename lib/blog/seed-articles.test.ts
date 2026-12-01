import { describe, expect, it } from "vitest"

import { auditArticle } from "./audit"
import { listBlogPosts } from "./legacy"

const SLUG = "atai-analytics-free-product-analytics"

describe("Atai Analytics article seed", () => {
  const post = listBlogPosts().find((entry) => entry.slug === SLUG)

  it("is a complete, importable article", () => {
    expect(post).toBeDefined()
    if (!post) return

    expect(post.title).toContain("Atai Analytics")
    expect(post.description.length).toBeGreaterThanOrEqual(50)
    expect(post.description.length).toBeLessThanOrEqual(160)
    expect(post.category).toBe("product-education")
    expect(post.featuredImage).toEqual({
      url: "https://atai.ink/landing-images/atai-growth.png",
      alt: "Atai Growth workspace showing product analytics, conversion and retention data",
    })
    expect(post.tags).toContain("atai analytics")
    expect(post.body).toContain("## Frequently asked questions")
    expect(post.body).toContain("](/sdk)")
    expect(post.body).toContain("](/pricing)")
    expect(post.body).toContain("](/register)")
  })

  it("passes the blog audit without errors", () => {
    expect(post).toBeDefined()
    if (!post) return

    const report = auditArticle(
      {
        id: `seed-${post.slug}`,
        slug: post.slug,
        title: post.title,
        description: post.description,
        excerpt: post.excerpt,
        body: post.body,
        author: { name: "Atai Team", role: "Editorial" },
        featuredImage: post.featuredImage,
        seo: {},
        competitor: post.competitor,
        comparison: post.comparison,
        publishedAt: post.date,
        tags: post.tags,
      },
      { nowMs: Date.parse("2026-11-30") },
    )

    expect(report.findings.filter((finding) => finding.severity === "error")).toEqual([])
    expect(report.wordCount).toBeGreaterThan(1_500)
  })
})
