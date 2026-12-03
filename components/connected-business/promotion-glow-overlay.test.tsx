import { readFileSync } from "node:fs"
import { resolve } from "node:path"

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
    expect(html).toContain("z-40")
    expect(html).toContain('aria-hidden="true"')
    expect(html).toContain("promotion-glow__wash")
    expect(html).toContain("promotion-glow__edge")
    expect(html).toContain("promotion-glow__ripple")
    expect(html).not.toContain("promotion-glow__blob")
  })

  it("renders nothing when promotion impact is off", () => {
    expect(renderToStaticMarkup(<PromotionGlowOverlay active={false} />)).toBe("")
  })

  it("uses pre-softened gradients and keeps a static edge under reduced motion", () => {
    const css = readFileSync(resolve(process.cwd(), "app/globals.css"), "utf8")
    const start = css.indexOf("/* ═══ Promotion impact")
    expect(start).toBeGreaterThan(-1)
    const block = css.slice(start)

    expect(block).not.toMatch(/filter:\s*blur/)
    expect(block).toContain("promotion-glow__wash")
    expect(block).toContain("promotion-glow__edge")
    expect(block).toContain("promotion-glow__ripple")
    expect(block).toContain("@media (prefers-reduced-motion: reduce)")
    expect(block).toMatch(/\.promotion-glow__edge\s*\{[^}]*opacity:\s*0\.92/)
  })
})
