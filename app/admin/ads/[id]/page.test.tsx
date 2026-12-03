import { describe, expect, it, vi } from "vitest"
import { renderToStaticMarkup } from "react-dom/server"

const { payload } = await vi.hoisted(() => ({
  payload: {
    request: {
      id: "adreq_1",
      status: "submitted",
      priority: "normal",
      business: { name: "Northwind Coffee", liveUrl: "https://northwind.coffee", description: "Roastery" },
      promote: { goals: ["Acquire customers"], pitch: "We roast beans in Leeds.", context: "" },
      audience: {},
      preferences: {},
      assets: [],
      creation: { mode: "use_existing", vision: "" },
      confirmations: {
        urlCorrect: true,
        infoAccurate: true,
        assetsAuthorized: true,
        manualExecutionUnderstood: true,
        noGuarantees: true,
        noAutoApproval: true,
      },
      payment: { status: "unpaid", creditsCharged: 0 },
    },
    dossier: {
      founder: { name: "Ada", email: "ada@example.com" },
      subject: {
        surface: "business",
        businessId: "biz_1",
        label: "Northwind Coffee",
        url: "https://northwind.coffee",
      },
      businessContext: {
        surface: "business",
        businessId: "biz_1",
        label: "Northwind Coffee",
        url: "https://northwind.coffee",
        business: { id: "biz_1", name: "Northwind Coffee", status: "active", createdAt: 10 },
        applications: [],
        members: [{ name: "Ada", email: "ada@example.com", role: "owner" }],
        verifiedDomains: [{ hostname: "northwind.coffee", verifiedAt: 11, verifiedMethod: "html_file" }],
        project: null,
        profile: {
          displayName: "Northwind Coffee",
          description: "A neighbourhood roastery.",
          targetCustomers: "Independent cafés",
          objectives: ["Acquire more customers"],
          website: null,
          assessment: null,
        },
        analytics: {
          windowDays: 30,
          sampled: false,
          sessions: 12,
          visitors: 10,
          pageViews: 40,
          bounceRate: 0.25,
          medianSessionMs: 30_000,
          lastEventAt: 12,
          topPages: [{ path: "/", views: 20, visitors: 8 }],
          entryPages: [{ path: "/", sessions: 10 }],
          exitPages: [{ path: "/pricing", sessions: 4 }],
          topClicks: [],
          channels: [{ channel: "organic", sessions: 8 }],
          campaigns: [],
          conversions: [{ name: "signup", count: 2 }],
          revenue: { totalMinor: 1200, currency: "GBP" },
          signals: ["People stop on the pricing page."],
        },
        seo: null,
        growth: { packages: [], blog: [] },
        campaignHistory: [],
        otherProjects: [],
        redaction: {
          exclusions: ["Passwords and authentication secrets"],
          note: "Included only to tailor this campaign.",
        },
      },
      redaction: {
        exclusions: ["Passwords and authentication secrets"],
        note: "Included only to tailor this campaign.",
      },
      project: {},
      application: { valueProposition: "", marketingPlan: "" },
      founderStrategy: null,
      generatedAds: [],
    },
    events: [],
    activities: [],
    performance: [],
    packages: [],
  },
}))

vi.mock("swr", () => ({
  default: () => ({ data: payload, error: null, isLoading: false, mutate: vi.fn() }),
}))
vi.mock("next/navigation", () => ({ useParams: () => ({ id: "adreq_1" }) }))
vi.mock("next/link", () => ({
  default: ({ href, children }: { href: string; children?: unknown }) => (
    <a href={typeof href === "string" ? href : "#"}>{children as never}</a>
  ),
}))
vi.mock("@/lib/client/api", () => ({ jsonFetcher: vi.fn(), patchJson: vi.fn() }))

import AdminAdsDetailPage from "@/app/admin/ads/[id]/page"

describe("admin campaign detail", () => {
  it("renders the readable business brief instead of a raw JSON blob", () => {
    const html = renderToStaticMarkup(<AdminAdsDetailPage />)

    expect(html).toContain("Business workspace")
    expect(html).toContain("Northwind Coffee")
    expect(html).toContain("Analytics")
    expect(html).toContain("Sessions")
    expect(html).toContain("What Atai never shares")
    expect(html).toContain("Passwords and authentication secrets")
    expect(html).not.toContain("&quot;business&quot;:")
    expect(html).not.toContain("Quotation builder")
    expect(html).not.toContain("Send quotation")
    expect(html).not.toContain("Manual execution</h3>")
    expect(html).not.toContain("Send to founder")
    expect(html).not.toContain("Request received")
  })
})
