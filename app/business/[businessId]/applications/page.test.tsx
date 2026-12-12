import { renderToStaticMarkup } from "react-dom/server"
import { beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  businessPageContext: vi.fn(),
  businessSections: vi.fn(),
  ensurePrimaryApplication: vi.fn(),
  verifiedHostnameForBusiness: vi.fn(),
  readHostnameOf: vi.fn(),
  requireBusinessAccess: vi.fn(),
}))

vi.mock("@/lib/connected-business/page-context", () => ({ businessPageContext: mocks.businessPageContext }))
vi.mock("@/lib/connected-business/sections", () => ({ businessSections: mocks.businessSections }))
vi.mock("@/lib/connected-business/anchor", () => ({
  ensurePrimaryApplication: mocks.ensurePrimaryApplication,
  verifiedHostnameForBusiness: mocks.verifiedHostnameForBusiness,
}))
vi.mock("@/lib/existing-business/view", () => ({ readHostnameOf: mocks.readHostnameOf }))
vi.mock("@/lib/business/access", () => ({ requireBusinessAccess: mocks.requireBusinessAccess }))
vi.mock("@/components/connected-business/business-workspace", () => ({
  BusinessWorkspace: (props: {
    verifiedHost?: string | null
    parentDomain?: string | null
    sharedHost?: boolean
  }) => (
    <div
      data-testid="workspace"
      data-verified={props.verifiedHost ?? ""}
      data-parent={props.parentDomain ?? ""}
      data-shared={String(props.sharedHost ?? false)}
    />
  ),
}))

import BusinessApplicationsPage from "./page"

const render = async () =>
  renderToStaticMarkup(await BusinessApplicationsPage({ params: Promise.resolve({ businessId: "biz_1" }) }))

describe("Business applications page", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.businessPageContext.mockResolvedValue({
      actor: { userId: "u1" },
      business: { id: "biz_1", name: "Study", status: "active" },
      project: { id: "anchor_1" },
    })
    mocks.businessSections.mockResolvedValue({ applications: [], archivedApplications: [], members: [] })
    mocks.ensurePrimaryApplication.mockResolvedValue(null)
    mocks.verifiedHostnameForBusiness.mockResolvedValue("study.example.com")
    mocks.readHostnameOf.mockReturnValue("study.example.com")
    mocks.requireBusinessAccess.mockResolvedValue({ role: "owner" })
  })

  it("adds subdomains under the registrable domain of the proved host", async () => {
    const html = await render()

    expect(html).toContain(">Applications</h1>")
    expect(html).toContain("study.example.com")
    expect(html).toContain("0 subdomains")
    expect(html).toContain("Domain proved")
    expect(html).toContain("Manage addresses")
    expect(html).toContain('data-verified="study.example.com"')
    expect(html).toContain('data-parent="example.com"')
    expect(html).toContain('data-shared="false"')
    expect(mocks.ensurePrimaryApplication).toHaveBeenCalledWith({
      businessId: "biz_1",
      actor: { userId: "u1" },
      project: { id: "anchor_1" },
      name: "Study",
    })
  })

  it("locks subdomains until the domain is proved", async () => {
    mocks.verifiedHostnameForBusiness.mockResolvedValue(null)

    const html = await render()

    expect(html).toContain("Domain not proved")
    expect(html).toContain("Prove your domain")
    expect(html).toContain('data-verified=""')
  })

  it("shows a read-only member the connection instead of domain controls", async () => {
    mocks.verifiedHostnameForBusiness.mockResolvedValue(null)
    mocks.requireBusinessAccess.mockRejectedValue(new Error("forbidden"))

    const html = await render()

    expect(html).toContain("Only the owner can add, archive or restore an application.")
    expect(html).toContain("View connection")
    expect(html).not.toContain("Prove your domain")
    expect(mocks.ensurePrimaryApplication).not.toHaveBeenCalled()
  })

  it("does not offer sibling subdomains on a shared host", async () => {
    mocks.verifiedHostnameForBusiness.mockResolvedValue("myapp.vercel.app")

    const html = await render()

    expect(html).toContain('data-shared="true"')
    expect(html).toContain('data-parent=""')
  })
})
