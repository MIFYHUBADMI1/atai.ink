import { describe, expect, it } from "vitest"

import { BUILDER_PROVIDERS } from "@/lib/types/builder"
import { capabilitiesFor, GITHUB_HANDOFF_PROVIDERS, providerSupports } from "./capabilities"

describe("builder capabilities", () => {
  it("only direct-API providers claim direct execution", () => {
    const direct = BUILDER_PROVIDERS.filter((provider) => providerSupports(provider, "direct_dispatch"))
    expect(direct).toEqual(["cursor", "lovable"])
  })

  it("gives Lovable MCP direct execution, status and a prompt-link fallback", () => {
    expect(providerSupports("lovable", "direct_dispatch")).toBe(true)
    expect(providerSupports("lovable", "execution_status")).toBe(true)
    expect(providerSupports("lovable", "follow_up")).toBe(true)
    expect(providerSupports("lovable", "prompt_link")).toBe(true)
  })

  it("keeps every GitHub handoff provider honest", () => {
    for (const provider of GITHUB_HANDOFF_PROVIDERS) {
      expect(providerSupports(provider, "issue_handoff")).toBe(true)
      expect(providerSupports(provider, "direct_dispatch")).toBe(false)
    }
    expect(capabilitiesFor("github")).toContain("repository")
  })
})
