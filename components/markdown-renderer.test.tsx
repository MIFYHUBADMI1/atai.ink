import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"

import { MarkdownRenderer } from "./markdown-renderer"

describe("MarkdownRenderer", () => {
  it("renders GFM tables with a zebra body and a header band", () => {
    const html = renderToStaticMarkup(
      <MarkdownRenderer variant="document">
        {"| Check | Result |\n| --- | --- |\n| Title | OK |\n| Canonical | Missing |"}
      </MarkdownRenderer>,
    )
    expect(html).toContain("<table")
    expect(html).toContain("<thead")
    expect(html).toContain("even:bg-muted/20")
    expect(html).toContain("overflow-x-auto")
  })

  it("turns emoji status cells into readable badges", () => {
    const html = renderToStaticMarkup(
      <MarkdownRenderer variant="document">{"| Check | Result |\n| --- | --- |\n| Title | ✅ Pass |\n| Canonical | ❌ Fail |"}</MarkdownRenderer>,
    )
    expect(html).toContain("Pass")
    expect(html).toContain("Fail")
    expect(html).toContain("bg-emerald-500/10")
    expect(html).toContain("bg-rose-500/10")
    expect(html).not.toContain("✅")
    expect(html).not.toContain("❌")
  })

  it("renders headings, inline code and lists as markup", () => {
    const html = renderToStaticMarkup(
      <MarkdownRenderer>{"## Plan\n\n- one\n- two\n\nUse `robots.txt` first."}</MarkdownRenderer>,
    )
    expect(html).toContain("<h2")
    expect(html).toContain("<ul")
    expect(html).toContain("<code")
    expect(html).not.toContain("## Plan")
  })
})
