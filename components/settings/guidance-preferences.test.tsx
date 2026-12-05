import { describe, expect, it, vi } from "vitest"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"

vi.mock("swr", () => ({ useSWRConfig: () => ({ mutate: async () => {} }) }))
vi.mock("@/lib/client/api", () => ({ patchJson: vi.fn() }))

const { GuidancePreferences } = await import("./guidance-preferences")

describe("GuidancePreferences", () => {
  it("renders the switch on", () => {
    const html = renderToStaticMarkup(createElement(GuidancePreferences, { showPrompts: true }))

    expect(html).toContain("In-context tour prompts")
    expect(html).toContain('aria-checked="true"')
    expect(html).toContain(">On<")
  })

  it("renders the switch off", () => {
    const html = renderToStaticMarkup(createElement(GuidancePreferences, { showPrompts: false }))

    expect(html).toContain('aria-checked="false"')
    expect(html).toContain(">Off<")
  })

  it("keeps the tour library available in the copy", () => {
    const html = renderToStaticMarkup(createElement(GuidancePreferences, { showPrompts: false }))

    expect(html).toContain("The tour library stays open")
    expect(html).toContain('href="/tours"')
  })
})
