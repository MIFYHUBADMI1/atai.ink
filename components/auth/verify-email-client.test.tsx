import { describe, expect, it, vi } from "vitest"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"

vi.mock("@/lib/client/api", () => ({ postJson: vi.fn() }))

import { VerifyEmailClient } from "./verify-email-client"

function render(token?: string) {
  return renderToStaticMarkup(createElement(VerifyEmailClient, { token }))
}

describe("VerifyEmailClient", () => {
  it("waits for an explicit click instead of consuming the token on mount", () => {
    const html = render("a".repeat(43))

    expect(html).toContain("Confirm your email")
    expect(html).toContain("Confirm my email")
    expect(html).not.toContain("Confirming your email")
  })

  it("explains a link that arrived without a token", () => {
    const html = render(undefined)

    expect(html).toContain("Verification failed")
    expect(html).toContain("missing a verification token")
    expect(html).not.toContain("Confirm my email")
  })
})
