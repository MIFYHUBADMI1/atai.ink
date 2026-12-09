import type { ComponentProps } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"

import type { BusinessDoc, ConnectedApplicationDoc } from "@/lib/types/business"

import { BusinessWorkspace } from "./business-workspace"

const business: BusinessDoc = {
  id: "biz_1",
  ownerId: "u1",
  name: "Study",
  status: "active",
  schemaVersion: 1,
  createdAt: 1,
  updatedAt: 1,
}

const application: ConnectedApplicationDoc = {
  id: "app_1",
  businessId: "biz_1",
  name: "Shop",
  kind: "storefront",
  primaryUrl: "https://shop.example.com",
  hostname: "shop.example.com",
  basePath: "",
  trustDomain: "shop.example.com",
  hostVerified: false,
  connection: {},
  createdAt: 1,
  updatedAt: 1,
}

function render(props: Partial<ComponentProps<typeof BusinessWorkspace>> = {}) {
  return renderToStaticMarkup(
    <BusinessWorkspace
      business={business}
      applications={[application]}
      archivedApplications={[]}
      members={[]}
      initialTab="Applications"
      showTabBar={false}
      showHeader={false}
      verifiedHost="example.com"
      parentDomain="example.com"
      canManageApplications
      canManageMembers
      {...props}
    />,
  )
}

describe("BusinessWorkspace applications", () => {
  it("adds a subdomain under the proved domain and groups apps by hostname", () => {
    const html = render()

    expect(html).toContain("Add a subdomain")
    expect(html).toContain(".example.com")
    expect(html).toContain("shop.example.com")
    expect(html).toContain("Unverified")
    expect(html).toContain("Prove this address")
  })

  it("shows a verified group when the claim is live", () => {
    const html = render({ applications: [{ ...application, hostVerified: true }] })

    expect(html).toContain("Verified")
    expect(html).not.toContain("Prove this address")
  })

  it("locks the form until the domain is proved", () => {
    const html = render({ verifiedHost: null, parentDomain: null })

    expect(html).toContain("Prove the business")
    expect(html).toContain("Prove your domain")
  })

  it("explains a shared host instead of offering subdomains", () => {
    const html = render({ sharedHost: true, parentDomain: null, verifiedHost: "myapp.vercel.app" })

    expect(html).toContain("shared host")
    expect(html).not.toContain("Add subdomain")
  })

  it("has an honest empty state", () => {
    const html = render({ applications: [] })

    expect(html).toContain("No subdomains yet")
  })

  it("shows a teammate's email and hides member management from a read-only member", () => {
    const html = render({
      initialTab: "People",
      canManageApplications: false,
      canManageMembers: false,
      members: [
        {
          id: "mem_1",
          businessId: "biz_1",
          userId: "u2",
          userEmail: "finance@example.com",
          userName: "Fin",
          role: "finance",
          status: "active",
          scope: { kind: "all" },
          createdAt: 1,
          updatedAt: 1,
        },
      ],
    })

    expect(html).toContain("finance@example.com")
    expect(html).toContain("Only the owner can add or remove people.")
    expect(html).not.toContain("Add someone")
  })

  it("lets the owner remove access after the plan stops including members", () => {
    const html = render({
      initialTab: "People",
      canManageApplications: false,
      canManageMembers: false,
      canRemoveMembers: true,
      members: [
        {
          id: "mem_1",
          businessId: "biz_1",
          userId: "u2",
          role: "viewer",
          status: "active",
          scope: { kind: "all" },
          createdAt: 1,
          updatedAt: 1,
        },
      ],
    })

    expect(html).not.toContain("Add someone")
    expect(html).toContain("This plan does not include adding people. You can still remove access.")
    expect(html).toContain('aria-label="Remove person"')
  })

  it("shows a read-only application view without add or archive controls", () => {
    const html = render({ canManageApplications: false, canManageMembers: false })

    expect(html).toContain("shop.example.com")
    expect(html).not.toContain("Add a subdomain")
    expect(html).not.toContain("Archive shop")
    expect(html).not.toContain("Prove this address")
  })
})
