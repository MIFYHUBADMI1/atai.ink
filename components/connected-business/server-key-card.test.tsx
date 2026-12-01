import { describe, expect, it } from "vitest"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { ServerKeyCard } from "./server-key-card"

function render(credential: { secret: string; markdown: string } | null) {
  return renderToStaticMarkup(
    createElement(ServerKeyCard, {
      credential,
      generating: false,
      onGenerate: () => {},
      onDownload: () => {},
    }),
  )
}

describe("ServerKeyCard", () => {
  it("names the environment variable the server needs", () => {
    expect(render(null)).toContain("ATAI_API_KEY")
  })

  it("offers to generate a key before one exists", () => {
    const html = render(null)

    expect(html).toContain("Generate server key")
    expect(html).not.toContain("Download the brief")
  })

  it("shows the key and the brief once generated", () => {
    const html = render({ secret: "atai_production_abc123", markdown: "# brief" })

    expect(html).toContain("ATAI_API_KEY")
    expect(html).toContain("Download the brief")
    expect(html).toContain("Rotate key")
  })
})
