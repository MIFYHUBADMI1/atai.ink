import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"

import { BUILDER_PROVIDERS } from "@/lib/types/builder"
import { ProviderLogo } from "./provider-logo"

describe("ProviderLogo", () => {
  it("renders a mark for every supported provider", () => {
    for (const provider of BUILDER_PROVIDERS) {
      const html = renderToStaticMarkup(createElement(ProviderLogo, { provider }))
      expect(html).toContain("inline-flex")
      expect(html).not.toContain("undefined")
    }
  })
})
