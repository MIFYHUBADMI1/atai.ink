import { existsSync } from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"

import { PUBLIC_DOCS, publicDocBySlug, publicDocHref } from "./public-docs"

describe("public documentation registry", () => {
  it("only lists markdown files that exist", () => {
    for (const doc of PUBLIC_DOCS) {
      expect(doc.file.endsWith(".md"), doc.file).toBe(true)
      expect(existsSync(path.join(process.cwd(), "docs", doc.file)), doc.file).toBe(true)
    }
  })

  it("gives every public doc its own route", () => {
    for (const doc of PUBLIC_DOCS) {
      const route = path.join(process.cwd(), "app", "docs", doc.slug, "page.tsx")
      expect(existsSync(route), `missing route for /docs/${doc.slug}`).toBe(true)
    }
  })

  it("keeps slugs unique and out of internal folders", () => {
    const slugs = PUBLIC_DOCS.map((doc) => doc.slug)
    expect(new Set(slugs).size).toBe(slugs.length)

    for (const doc of PUBLIC_DOCS) {
      expect(doc.file.startsWith("audits/")).toBe(false)
      expect(doc.file.startsWith("history/")).toBe(false)
      expect(doc.file.startsWith("runbooks/")).toBe(false)
    }
  })

  it("resolves docs and their public URLs", () => {
    const blog = publicDocBySlug("blog-writing")
    expect(blog?.file).toBe("BLOG_WRITING_PLAYBOOK.md")
    expect(blog && publicDocHref(blog)).toBe("/docs/blog-writing")

    const analytics = publicDocBySlug("implementation/atai-product-analytics")
    expect(analytics?.group).toBe("Engineering notes")
    expect(analytics?.noindex).toBe(true)
  })
})
