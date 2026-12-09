import { describe, expect, it } from "vitest"

import {
  MAX_TEAM_INSTRUCTIONS,
  defaultBusinessTeamSettings,
  resolveBusinessTeamSettings,
  teamToneInstruction,
  validateTeamProfilePatch,
} from "./team-settings"

describe("resolveBusinessTeamSettings", () => {
  it("fills both teams with the defaults", () => {
    const settings = resolveBusinessTeamSettings()
    expect(settings.seoSpecialist).toMatchObject({
      name: "SEO Specialist",
      role: "Technical SEO and conversion specialist",
      tone: "direct",
      instructions: "",
    })
    expect(settings.analyticsTeam).toMatchObject({
      name: "Analytics Team",
      role: "Product analytics and retention lead",
      tone: "analytical",
    })
  })

  it("keeps a founder's edits and strips control characters", () => {
    const settings = resolveBusinessTeamSettings({
      seoSpecialist: {
        name: "  Search\u0000 Desk  ",
        role: "Local search lead",
        tone: "coaching",
        instructions: "Prioritise local pages.\r\nKeep it short.",
      },
    })
    expect(settings.seoSpecialist.name).toBe("Search Desk")
    expect(settings.seoSpecialist.instructions).toBe("Prioritise local pages.\nKeep it short.")
    expect(settings.seoSpecialist.tone).toBe("coaching")
  })

  it("falls back for an unknown tone and an empty name", () => {
    const settings = resolveBusinessTeamSettings({
      analyticsTeam: { name: "   ", tone: "shouty" as never },
    })
    expect(settings.analyticsTeam.name).toBe("Analytics Team")
    expect(settings.analyticsTeam.tone).toBe("analytical")
  })

  it("returns independent defaults", () => {
    const a = defaultBusinessTeamSettings()
    const b = defaultBusinessTeamSettings()
    a.seoSpecialist.name = "Changed"
    expect(b.seoSpecialist.name).toBe("SEO Specialist")
  })
})

describe("validateTeamProfilePatch", () => {
  it("accepts a valid patch", () => {
    expect(
      validateTeamProfilePatch("seoSpecialist", {
        name: "Search Desk",
        role: "Local search lead",
        tone: "warm",
        instructions: "Prioritise local pages.",
      }),
    ).toBeNull()
  })

  it("rejects an empty name or role", () => {
    expect(validateTeamProfilePatch("seoSpecialist", { name: " " })).toMatch(/name/i)
    expect(validateTeamProfilePatch("analyticsTeam", { role: " " })).toMatch(/role/i)
  })

  it("rejects an unsupported tone and oversized instructions", () => {
    expect(validateTeamProfilePatch("analyticsTeam", { tone: "shouty" as never })).toMatch(/tone/i)
    expect(
      validateTeamProfilePatch("analyticsTeam", { instructions: "x".repeat(MAX_TEAM_INSTRUCTIONS + 1) }),
    ).toMatch(/characters/i)
  })

  it("requires at least one setting", () => {
    expect(validateTeamProfilePatch("seoSpecialist", {})).toMatch(/at least one/i)
  })
})

describe("teamToneInstruction", () => {
  it("gives every tone a working-style sentence", () => {
    expect(teamToneInstruction("direct")).toContain("verdict")
    expect(teamToneInstruction("coaching")).toContain("why")
    expect(teamToneInstruction("analytical")).toContain("number")
    expect(teamToneInstruction("warm")).toContain("encouraging")
  })
})
