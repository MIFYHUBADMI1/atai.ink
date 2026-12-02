import { describe, expect, it } from "vitest"

import type { CampaignDoc } from "@/lib/types/db"

import { campaignCountsAsLaunched, toCampaignView, trackedLinkFor } from "./campaign-view"

const doc: CampaignDoc = {
  _id: { toString: () => "x" } as CampaignDoc["_id"],
  id: "campaign_1",
  userId: "user_1",
  projectId: "project_1",
  name: "Spring menu launch",
  objective: "Bring back last spring's customers.",
  channels: ["email"],
  status: "draft",
  kind: "manual",
  packageId: null,
  plannedBudgetCents: 25000,
  utmCampaign: "spring-menu-launch",
  startDate: 1_800_000_000_000,
  endDate: null,
  origin: "user_created",
  createdAt: 1_700_000_000_000,
  updatedAt: 1_700_000_000_000,
  pausedAt: null,
  cancelledAt: null,
}

describe("campaign view", () => {
  it("projects only the fields the browser may see", () => {
    const view = toCampaignView(doc)

    expect(view).toEqual({
      id: "campaign_1",
      name: "Spring menu launch",
      objective: "Bring back last spring's customers.",
      channels: ["email"],
      status: "draft",
      kind: "manual",
      packageId: null,
      plannedBudgetCents: 25000,
      utmCampaign: "spring-menu-launch",
      startDate: 1_800_000_000_000,
      endDate: null,
      createdAt: 1_700_000_000_000,
      updatedAt: 1_700_000_000_000,
    })
    expect(view).not.toHaveProperty("userId")
    expect(view).not.toHaveProperty("projectId")
  })

  it("reads a legacy row without a kind as a manual campaign", () => {
    const legacy = { ...doc } as CampaignDoc
    delete (legacy as { kind?: unknown }).kind
    delete (legacy as { packageId?: unknown }).packageId

    expect(toCampaignView(legacy)).toMatchObject({ kind: "manual", packageId: null })
  })

  it("counts a campaign as launched only after it leaves draft", () => {
    expect(campaignCountsAsLaunched("draft")).toBe(false)
    expect(campaignCountsAsLaunched("cancelled")).toBe(false)
    expect(campaignCountsAsLaunched("active")).toBe(true)
    expect(campaignCountsAsLaunched("paused")).toBe(true)
    expect(campaignCountsAsLaunched("completed")).toBe(true)
  })

  it("builds a tracked link from the proved site and the campaign's own slug", () => {
    const link = trackedLinkFor(doc, "https://bakery.example")
    const url = new URL(link ?? "")

    expect(url.origin).toBe("https://bakery.example")
    expect(url.searchParams.get("utm_source")).toBe("email")
    expect(url.searchParams.get("utm_medium")).toBe("email")
    expect(url.searchParams.get("utm_campaign")).toBe("spring-menu-launch")
  })

  it("falls back to a slug of the name when no campaign slug was stored", () => {
    const link = trackedLinkFor({ ...doc, utmCampaign: null }, "https://bakery.example")

    expect(new URL(link ?? "").searchParams.get("utm_campaign")).toBe("spring-menu-launch")
  })

  it("returns no link when the site address is unknown", () => {
    expect(trackedLinkFor(doc, null)).toBeNull()
  })
})
