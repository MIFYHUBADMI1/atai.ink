import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"

import { PromotionGlowOverlay } from "./promotion-glow-overlay"

describe("PromotionGlowOverlay", () => {
  it("renders a non-interactive full-screen layer when promotion impact is on", () => {
    const html = renderToStaticMarkup(<PromotionGlowOverlay active />)

    expect(html).toContain("data-promotion-glow")
    expect(html).toContain("promotion-glow--visible")
    expect(html).toContain("pointer-events-none")
    expect(html).toContain("fixed inset-0")
    expect(html).toContain('aria-hidden="true"')
    expect(html).toContain("promotion-glow__ripple")
    expect(html).toContain("promotion-glow__blob")
  })

  it("renders nothing when promotion impact is off", () => {
    expect(renderToStaticMarkup(<PromotionGlowOverlay active={false} />)).toBe("")
  })
})
