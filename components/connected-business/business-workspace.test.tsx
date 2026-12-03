import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

import type { BusinessDoc } from "@/lib/types/business"

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}))

const { BusinessWorkspace } = await import("./business-workspace")

const business: BusinessDoc = {
  id: "biz_1",
  ownerId: "u1",
  name: "Acme",
  status: "active",
  schemaVersion: 1,
  createdAt: 1,
  updatedAt: 1,
}

function render(doc: BusinessDoc) {
  return renderToStaticMarkup(
    <BusinessWorkspace
      business={doc}
      applications={[]}
      archivedApplications={[]}
      members={[]}
      initialTab="Settings"
      showTabBar={false}
      showHeader={false}
    />,
  )
}

describe("business settings profile", () => {
  it("offers a logo upload and keeps the name in the same card", () => {
    const html = render(business)

    expect(html).toContain("Business profile")
    expect(html).toContain("Upload logo")
    expect(html).toContain("Business name")
    expect(html).toContain("Acme")
  })

  it("shows the uploaded mark and offers a change or remove action", () => {
    const html = render({
      ...business,
      logo: {
        url: "https://ik.imagekit.io/test/Atai/businesses/biz_1/logo/mark.png",
        updatedAt: 1,
      },
    })

    expect(html).toContain('src="https://ik.imagekit.io/test/Atai/businesses/biz_1/logo/mark.png"')
    expect(html).toContain("Change logo")
    expect(html).toContain("Remove")
  })
})
