import { describe, expect, it } from "vitest"
import { buildFounderProfile } from "./founder-profile"

describe("buildFounderProfile", () => {
  it("translates onboarding ids into the labels the founder chose", () => {
    const profile = buildFounderProfile("Amina", {
      role: "founder",
      source: "producthunt",
      revenueTarget: "10k_50k",
      targetUsers: "100_1k",
      hoursPerDay: "2-3",
      intent: "full_business_help",
      path: "connect",
      selectedPlanId: "growth",
    })

    expect(profile).toContain("Name: Amina")
    expect(profile).toContain("Role: Founder")
    expect(profile).toContain("Revenue target: $10k–$50k / year")
    expect(profile).toContain("Customer scale: 100–1,000")
    expect(profile).toContain("Time available: 2–3 hours / day")
    expect(profile).toContain("Wants from Atai: Product and business")
    expect(profile).toContain("Starting path: Connect a business you already run")
    expect(profile).toContain("Plan chosen in onboarding: Growth")
    expect(profile).not.toContain("full_business_help")
  })

  it("keeps the founder's own words, bounded", () => {
    const profile = buildFounderProfile("Amina", {
      businessDescription: "A clinic booking product for small physiotherapy practices.",
      businessGoal: "Get 50 clinics to pay for a yearly plan.",
    })
    expect(profile).toContain("Building: A clinic booking product")
    expect(profile).toContain("Goal: Get 50 clinics")
  })

  it("returns nothing when onboarding has no usable answers", () => {
    expect(buildFounderProfile("Amina", null)).toBe("")
    expect(buildFounderProfile("Amina", {})).toBe("")
  })
})
