import { describe, expect, it } from "vitest"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { ReadProgress } from "./read-progress"

function render(overrides: Partial<Parameters<typeof ReadProgress>[0]> = {}) {
  return renderToStaticMarkup(
    createElement(ReadProgress, {
      website: { status: "pending", analyzed: false, url: "https://bakery.example" },
      assessment: { status: "pending" },
      ...overrides,
    }),
  )
}

describe("ReadProgress", () => {
  it("says the co-founder is working, with both stages listed", () => {
    const html = render()

    expect(html).toContain("Your co-founder is on it")
    expect(html).toContain("Reading bakery.example")
    expect(html).toContain("Writing your first read")
    // The reassuring expectation, so a wait never reads as a dead page.
    expect(html).toContain("Usually under two minutes")
  })

  it("names what it is doing right now instead of a generic spinner", () => {
    const reading = render({ website: { status: "processing", analyzed: false, url: "https://bakery.example" } })
    expect(reading).toContain("Reading bakery.example")

    const writing = render({
      website: { status: "completed", analyzed: true, url: "https://bakery.example" },
      assessment: { status: "processing" },
    })
    expect(writing).toContain("Writing your first read from what it just read")
  })

  it("marks a finished stage done and the next one up next", () => {
    const html = render({
      website: { status: "completed", analyzed: true, url: "https://bakery.example" },
      assessment: { status: "processing" },
    })

    expect(html).toContain("Done")
    expect(html).toContain("Writing…")
  })

  it("uses the domain hostname when one is known", () => {
    const html = render({ hostname: "shop.bakery.example" })
    expect(html).toContain("Reading shop.bakery.example")
  })
})
