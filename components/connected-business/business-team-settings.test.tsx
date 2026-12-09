import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}))

import { BusinessTeamSettings } from "./business-team-settings"

const initial = {
  seoSpecialist: {
    name: "Search Growth Desk",
    role: "Local search lead",
    tone: "coaching" as const,
    instructions: "Prioritise local pages.",
  },
  analyticsTeam: {
    name: "Analytics Team",
    role: "Product analytics and retention lead",
    tone: "analytical" as const,
    instructions: "",
  },
}

function render(overrides: Partial<Parameters<typeof BusinessTeamSettings>[0]> = {}) {
  return renderToStaticMarkup(
    <BusinessTeamSettings
      businessId="biz_1"
      initial={initial}
      canManage
      canCustomize
      denialMessage={null}
      archived={false}
      {...overrides}
    />,
  )
}

describe("BusinessTeamSettings", () => {
  it("shows both teams with their names, roles and preferences", () => {
    const html = render()
    expect(html).toContain('id="specialist-teams"')
    expect(html).toContain("Search Growth Desk")
    expect(html).toContain("Local search lead")
    expect(html).toContain("Prioritise local pages.")
    expect(html).toContain("Analytics Team")
    expect(html).toContain("Focus and preferences")
    expect(html).toContain("Save team")
  })

  it("explains the Scale gate without hiding the current settings", () => {
    const html = render({
      canCustomize: false,
      denialMessage: "Team customisation requires Scale or higher.",
    })
    expect(html).toContain("Team customisation requires Scale or higher.")
    expect(html).toContain("See plans")
    expect(html).toContain("Search Growth Desk")
  })

  it("explains the archived read-only state", () => {
    const html = render({ archived: true })
    expect(html).toContain("Restore this business before changing its teams.")
  })

  it("explains the owner/admin gate", () => {
    const html = render({ canManage: false })
    expect(html).toContain("Only an owner or admin can change the specialist teams.")
  })
})
