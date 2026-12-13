import { describe, expect, it } from "vitest"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"

import { MarkdownArticle } from "./markdown-article"

describe("MarkdownArticle", () => {
  it("renders bundled documentation images", () => {
    const html = renderToStaticMarkup(
      createElement(MarkdownArticle, {
        markdown: "![At a glance](/landing-images/analytics-at-a-glance.webp)",
      }),
    )

    expect(html).toContain('src="/landing-images/analytics-at-a-glance.webp"')
    expect(html).toContain('alt="At a glance"')
  })
})
