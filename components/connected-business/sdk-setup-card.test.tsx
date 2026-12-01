import { describe, expect, it } from "vitest"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { SdkSetupCard } from "./sdk-setup-card"

function render() {
  return renderToStaticMarkup(createElement(SdkSetupCard, { generating: false, onDownload: () => {} }))
}

describe("SdkSetupCard", () => {
  it("names the install command instead of describing it", () => {
    expect(render()).toContain("npm install @atai-group/sdk")
  })

  it("offers the brief as a file to hand to an agent", () => {
    const html = render()

    expect(html).toContain("Download the brief")
    expect(html).toContain("follow this brief")
  })

  it("points at the key handoff and the reference", () => {
    const html = render()

    expect(html).toContain("After your agent or team finishes")
    expect(html).toContain('href="/sdk"')
  })
})
