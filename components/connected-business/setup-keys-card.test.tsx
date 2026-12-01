import { describe, expect, it } from "vitest"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"

import { CREDENTIAL_EXPLANATIONS, SetupKeysCard } from "./setup-keys-card"

function render(credential: { secret: string; markdown: string } | null = null) {
  return renderToStaticMarkup(
    createElement(SetupKeysCard, {
      businessId: "biz_1",
      credential,
      generatingServer: false,
      onGenerateServer: async () => null,
    }),
  )
}

describe("SetupKeysCard", () => {
  it("names both values and keeps them hidden until asked for", () => {
    const html = render()

    expect(html).toContain("NEXT_PUBLIC_ATAI_PUBLISHABLE_KEY")
    expect(html).toContain("ATAI_API_KEY")
    expect(html).toContain("After your agent or team finishes")
    expect(html).toContain("Generate publishable key")
    expect(html).toContain("Generate server key")
    expect(html).toContain("What is NEXT_PUBLIC_ATAI_PUBLISHABLE_KEY?")
    expect(html).toContain("What is ATAI_API_KEY?")
  })

  it("shows a generated server key only after the founder asks", () => {
    const html = render({ secret: "atai_production_secret", markdown: "# brief" })

    expect(html).toContain("Show key")
    expect(html).not.toContain("atai_production_secret")
  })

  it("explains the role and limits of each credential", () => {
    expect(CREDENTIAL_EXPLANATIONS.publishable.cannot).toContain("spend a credit")
    expect(CREDENTIAL_EXPLANATIONS.publishable.where).toContain("meant to be public")
    expect(CREDENTIAL_EXPLANATIONS.server.cannot).toContain("never be exposed")
    expect(CREDENTIAL_EXPLANATIONS.server.leaks).toContain("revoked")
  })
})
