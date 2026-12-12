import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"

import type { SocialWorkspaceSnapshot } from "@/lib/types/social"
import { SocialWorkspace } from "./social-workspace"

const locked: SocialWorkspaceSnapshot = {
  configured: true,
  enabled: true,
  planIncluded: false,
  planMessage: "Social publishing requires Premium Starter or higher.",
  providerStatus: "ready",
  cost: 100,
  accounts: [],
  posts: [],
}

describe("SocialWorkspace", () => {
  it("replaces a locked plan with the sealed cover, never the account grid", () => {
    const html = renderToStaticMarkup(
      <SocialWorkspace
        apiBase="/api/businesses/biz_1/social"
        surface="business"
        projectName="Acme"
        initialSnapshot={locked}
      />,
    )

    expect(html).toContain("Social publishing")
    expect(html).toContain("Premium Starter")
    expect(html).not.toContain("Connected accounts")
    expect(html).not.toContain("Connect an account")
  })
})
