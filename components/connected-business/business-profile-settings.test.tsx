import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

import type { BusinessDoc } from "@/lib/types/business"

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}))

const { BusinessProfileSettings } = await import("./business-profile-settings")

const business: BusinessDoc = {
  id: "biz_1",
  ownerId: "u1",
  name: "Acme",
  status: "active",
  description: "We fix homes.",
  industry: "Home services",
  schemaVersion: 1,
  createdAt: 1,
  updatedAt: 1,
}

function render(doc: BusinessDoc, canManage = true) {
  return renderToStaticMarkup(
    <BusinessProfileSettings business={doc} canManage={canManage} />,
  )
}

describe("business profile settings", () => {
  it("offers a logo upload and keeps the profile in one card", () => {
    const html = render(business)

    expect(html).toContain("Business profile")
    expect(html).toContain("Upload logo")
    expect(html).toContain("Industry")
    expect(html).toContain("Description")
    expect(html).toContain("We fix homes.")
    expect(html).toContain("Home services")
  })

  it("shows the uploaded mark and offers a change or remove action", () => {
    const html = render({
      ...business,
      logoUrl: "https://ik.imagekit.io/test/Atai/businesses/biz_1/logo/mark.png",
    })

    expect(html).toContain('src="https://ik.imagekit.io/test/Atai/businesses/biz_1/logo/mark.png"')
    expect(html).toContain("Change logo")
    expect(html).toContain("Remove")
  })

  it("renders read-only for a member without business.manage", () => {
    const html = render(business, false)

    expect(html).toContain("Only an owner or admin can change these settings.")
    expect(html).not.toContain("Save profile")
  })
})
