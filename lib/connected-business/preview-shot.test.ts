import { describe, expect, it } from "vitest"

import { previewTargetUrl } from "./preview-shot"

describe("previewTargetUrl", () => {
  it("resolves a recorded path on the founder's own origin", () => {
    expect(previewTargetUrl("https://acme.com", "/pricing")).toBe("https://acme.com/pricing")
    expect(previewTargetUrl("https://acme.com", "/")).toBe("https://acme.com/")
  })

  it("collapses a protocol-relative or absolute path back onto the site", () => {
    expect(previewTargetUrl("https://acme.com", "//evil.example/x")).toBe("https://acme.com/evil.example/x")
    expect(previewTargetUrl("https://acme.com", "https://evil.example/x")).toBe(
      "https://acme.com/https://evil.example/x",
    )
  })

  it("normalises traversal segments inside the site", () => {
    expect(previewTargetUrl("https://acme.com", "/a/../b")).toBe("https://acme.com/b")
  })

  it("refuses an origin that is not http(s)", () => {
    expect(() => previewTargetUrl("javascript:alert(1)", "/x")).toThrow("PREVIEW_ORIGIN_INVALID")
  })

  it("caps a hostile path length", () => {
    expect(previewTargetUrl("https://acme.com", `/${"a".repeat(5_000)}`).length).toBeLessThan(2_100)
  })
})
