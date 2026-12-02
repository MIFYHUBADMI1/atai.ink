import { describe, expect, it } from "vitest"
import { renderToStaticMarkup } from "react-dom/server"

import { AdPackages } from "./ad-packages"
import type { AdPackageOfferView } from "@/lib/connected-business/ads-packages"

/**
 * The package cards say what the founder is buying before they click: the
 * price, the run length, the reach and the fact that a person executes it.
 */

const pkg: AdPackageOfferView = {
  id: "pkg_reach",
  name: "Reach Starter",
  description: "Two weeks of paid social, prepared and run by Atai.",
  durationDays: 14,
  creditsPrice: 9000,
  estimatedImpressionsMin: 20_000,
  estimatedImpressionsMax: 40_000,
  channels: ["Instagram", "Facebook"],
}

const base = {
  businessId: "biz_1",
  businessName: "Northwind Coffee",
  siteUrl: "https://northwind.coffee",
  canBuy: true,
}

describe("AdPackages", () => {
  it("renders nothing when no package is on sale", () => {
    expect(renderToStaticMarkup(<AdPackages {...base} packages={[]} />)).toBe("")
  })

  it("shows the price, duration and reach of a package", () => {
    const html = renderToStaticMarkup(<AdPackages {...base} packages={[pkg]} />)
    expect(html).toContain("Reach Starter")
    expect(html).toContain("9,000")
    expect(html).toContain("14 days")
    expect(html).toContain("Instagram")
    expect(html).toContain("Manual execution")
  })

  it("does not offer to buy a package when no address is proved", () => {
    const html = renderToStaticMarkup(<AdPackages {...base} packages={[pkg]} siteUrl={null} />)
    expect(html).toContain("Prove your domain first")
    expect(html).toContain("disabled")
  })

  it("tells a non-owner member who can buy", () => {
    const html = renderToStaticMarkup(<AdPackages {...base} packages={[pkg]} canBuy={false} />)
    expect(html).toContain("Only the business owner can buy")
  })
})
