import { describe, expect, it, vi } from "vitest"
import { renderToStaticMarkup } from "react-dom/server"

import { CampaignRow } from "./launch-campaign-dialog"
import type { CampaignView } from "@/lib/connected-business/campaign-view"

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

const campaign: CampaignView = {
  id: "campaign_1",
  name: "Spring menu launch",
  objective: "Bring back last spring's customers.",
  channels: ["email"],
  status: "draft",
  plannedBudgetCents: 25000,
  utmCampaign: "spring-menu-launch",
  startDate: null,
  endDate: null,
  createdAt: 1,
  updatedAt: 1,
}

const render = (view: CampaignView, siteUrl: string | null = "https://bakery.example") =>
  renderToStaticMarkup(
    <CampaignRow campaign={view} siteUrl={siteUrl} busy={false} onLaunch={() => {}} onPause={() => {}} />,
  )

describe("campaign row", () => {
  it("offers Launch for a draft and carries the tracked link", () => {
    const html = render(campaign)

    expect(html).toContain("Spring menu launch")
    expect(html).toContain("Draft")
    expect(html).toContain("Launch")
    expect(html).toContain("utm_campaign=spring-menu-launch")
    expect(html).toContain("utm_source=email")
    expect(html).toContain("Tracked link")
  })

  it("offers Pause once a campaign is live, and never both", () => {
    const html = render({ ...campaign, status: "active" })

    expect(html).toContain("Live")
    expect(html).toContain("Pause")
    expect(html).not.toContain(">Launch<")
  })

  it("offers Resume for a paused campaign", () => {
    const html = render({ ...campaign, status: "paused" })

    expect(html).toContain("Paused")
    expect(html).toContain("Resume")
  })

  it("hides the tracked link for a cancelled campaign", () => {
    const html = render({ ...campaign, status: "cancelled" })

    expect(html).toContain("Cancelled")
    expect(html).not.toContain("utm_campaign")
  })

  it("shows the tracked budget as a tracked number, not spend", () => {
    const html = render(campaign)

    expect(html).toContain("Budget $250 (tracked)")
  })

  it("says so when the site address is unknown", () => {
    const html = render(campaign, null)

    expect(html).not.toContain("Tracked link")
  })
})
