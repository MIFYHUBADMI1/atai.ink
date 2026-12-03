import { beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("server-only", () => ({}))

const {
  businessIdForProject,
  businessesCol,
  connectedApplicationsCol,
  businessMembersCol,
  businessDomainsCol,
  usersCol,
  growthPackagePurchasesCol,
  blogContributionsCol,
  adCampaignRequestsCol,
  getProductAnalytics,
  getLatestSeoAudit,
  store,
} = await vi.hoisted(() => ({
  businessIdForProject: vi.fn(),
  businessesCol: vi.fn(),
  connectedApplicationsCol: vi.fn(),
  businessMembersCol: vi.fn(),
  businessDomainsCol: vi.fn(),
  usersCol: vi.fn(),
  growthPackagePurchasesCol: vi.fn(),
  blogContributionsCol: vi.fn(),
  adCampaignRequestsCol: vi.fn(),
  getProductAnalytics: vi.fn(),
  getLatestSeoAudit: vi.fn(),
  store: { getProject: vi.fn(), listProjects: vi.fn() },
}))

vi.mock("@/lib/connected-business/anchor", () => ({ businessIdForProject }))
vi.mock("@/lib/db/collections", () => ({
  businessesCol,
  connectedApplicationsCol,
  businessMembersCol,
  businessDomainsCol,
  usersCol,
}))
vi.mock("@/lib/db/growth-package-collections", () => ({ growthPackagePurchasesCol }))
vi.mock("@/lib/db/blog-contribution-collections", () => ({ blogContributionsCol }))
vi.mock("@/lib/db/ads-collections", () => ({ adCampaignRequestsCol }))
vi.mock("@/lib/analytics/product/service", () => ({ getProductAnalytics }))
vi.mock("@/lib/marketing/seo/service", () => ({ getLatestSeoAudit }))
vi.mock("@/lib/store/store", () => ({ store }))

import { loadCampaignSubjectContext } from "@/lib/marketing/ads/business-context"
import type { ProductSummary } from "@/lib/analytics/product/summary"
import type { AdCampaignRequestDoc } from "@/lib/types/ads"
import type { SeoAuditDoc } from "@/lib/types/db"

function cursor<T>(docs: T[]) {
  const chain = {
    limit: () => chain,
    sort: () => chain,
    toArray: async () => docs,
  }
  return chain
}

function collection<T>(docs: T[], one?: T | null) {
  return {
    findOne: vi.fn(async () => (one === undefined ? (docs[0] ?? null) : one)),
    find: vi.fn(() => cursor(docs)),
  }
}

const project = {
  id: "proj_1",
  userId: "user_1",
  name: "Northwind Coffee",
  state: "deployed",
  idea: "A neighbourhood roastery selling beans and subscriptions.",
  sourceUrl: "",
  deployment: { productionUrl: "https://northwind.coffee" },
  createdAt: 10,
  intake: {
    displayName: "Northwind Coffee",
    description: "A neighbourhood roastery selling beans and subscriptions.",
    targetCustomers: "Independent cafés in Leeds",
    objectives: ["acquire_customers"],
    website: {
      reading: {
        capturedAt: 11,
        digest: "",
        finalUrl: "https://northwind.coffee",
        pagesRead: 3,
        charsRead: 1200,
        pages: [{ url: "https://northwind.coffee", title: "Home", headings: [], excerpt: "Fresh beans.", chars: 400 }],
      },
    },
    assessment: {
      result: {
        generatedAt: 12,
        evidence: { websiteAnalysed: true, pagesCrawled: 3, ownerDescription: true, domainVerified: true },
        understanding: "A roastery.",
        currentPosition: "Early.",
        strengths: [{ title: "Local", detail: "Leeds", basis: "observed" }],
        challenges: [],
        growthOpportunities: [],
        technicalOpportunities: [],
        marketingOpportunities: [],
        priorities: [{ title: "Repeat orders", explanation: "", whyItMatters: "", expectedOutcome: "", priority: "immediate", ataiSection: "", route: "", executableNow: false }],
        actionPlan: [{ horizon: "immediate", items: ["Launch a subscription"] }],
        openQuestions: ["Who is the buyer?"],
      },
    },
  },
}

const analytics = {
  windowDays: 30,
  sampled: false,
  sessions: 12,
  visitors: 10,
  pageViews: 40,
  bounceRate: 0.25,
  medianSessionMs: 30_000,
  lastEventAt: 13,
  topPages: [{ path: "/", views: 20, visitors: 8, exits: 3 }],
  entryPages: [{ path: "/", sessions: 10 }],
  exitPages: [{ path: "/pricing", sessions: 4 }],
  topClicks: [{ label: "Buy", path: "/", count: 2 }],
  channels: [{ channel: "organic", sessions: 8, visitors: 6 }],
  campaigns: [{ campaign: "spring", channel: "organic", sessions: 4, visitors: 3 }],
  conversions: [{ name: "signup", count: 2, visitors: 2, revenueMinor: 0 }],
  revenue: { totalMinor: 1200, currency: "GBP", byCurrency: [] },
  signals: ["People stop on the pricing page."],
} as unknown as ProductSummary

const seo = {
  id: "seo_1",
  projectId: "proj_1",
  status: "completed",
  findings: [
    { id: "title_present", label: "Title present", status: "pass" },
    { id: "meta_description", label: "Meta description", status: "fail", observed: "Missing", severity: "high", category: "content" },
  ],
  score: { pass: 1, fail: 1, notObserved: 0 },
  analysis: {
    headline: "The site is readable but thin.",
    verdict: "Fix the description first.",
    scoreExplanation: "",
    mostCriticalFinding: { title: "Meta", whyItMatters: "", evidence: "", action: "", findingIds: [] },
    issues: [{ title: "Missing description", severity: "high", evidence: "No meta description", whyItMatters: "", action: "", findingIds: [] }],
    risks: [],
    whereToWork: [{ area: "Content", why: "", action: "Write descriptions", findingIds: [] }],
    nextSteps: ["Write a description"],
  },
  pagesCrawled: 3,
  completedAt: 14,
  createdAt: 14,
} as unknown as SeoAuditDoc

const request = {
  id: "adreq_1",
  userId: "user_1",
  projectId: "proj_1",
  purchaseSurface: "business",
  businessId: "biz_1",
  business: { name: "Northwind Coffee", liveUrl: "https://northwind.coffee" },
  promote: { goals: ["Acquire customers"], pitch: "Pitch" },
  preferences: { objective: "Acquire customers" },
  payment: { status: "paid", creditsCharged: 9000 },
  submittedAt: 1,
  createdAt: 1,
  updatedAt: 1,
} as unknown as AdCampaignRequestDoc

beforeEach(() => {
  vi.clearAllMocks()
  businessIdForProject.mockResolvedValue("biz_1")
  businessesCol.mockResolvedValue(
    collection([{ id: "biz_1", name: "Northwind Coffee", status: "active", createdAt: 10 }]),
  )
  connectedApplicationsCol.mockResolvedValue(
    collection([
      {
        id: "app_1",
        businessId: "biz_1",
        name: "Website",
        kind: "marketing_site",
        primaryUrl: "https://northwind.coffee",
        hostVerified: true,
        connection: { firstSeenAt: 11, lastSeenAt: 12 },
      },
    ]),
  )
  businessMembersCol.mockResolvedValue(collection([{ userId: "user_1", role: "owner" }]))
  businessDomainsCol.mockResolvedValue(
    collection([{ hostname: "northwind.coffee", verifiedAt: 13, verifiedMethod: "html_file" }]),
  )
  usersCol.mockResolvedValue(collection([{ id: "user_1", name: "Ada", email: "ada@example.com" }]))
  growthPackagePurchasesCol.mockResolvedValue(
    collection([
      {
        id: "gp_1",
        packageName: "Growth",
        status: "paid",
        expertPostState: "pending",
        creditsPrice: 5000,
        chargedAt: 14,
        blogPostCredits: 4,
        blogPostCreditsRemaining: 3,
      },
    ]),
  )
  blogContributionsCol.mockResolvedValue(
    collection([{ id: "bc_1", titleCache: "Hello", status: "in_review", submittedAt: 15 }]),
  )
  adCampaignRequestsCol.mockResolvedValue(
    collection([
      {
        id: "adreq_0",
        status: "approved",
        preferences: { objective: "Launch" },
        promote: { goals: [] },
        business: { name: "Northwind Coffee" },
        payment: { status: "paid", creditsCharged: 1000 },
        submittedAt: 2,
      },
    ]),
  )
  getProductAnalytics.mockResolvedValue(analytics)
  getLatestSeoAudit.mockResolvedValue(seo)
  store.getProject.mockResolvedValue(project)
  store.listProjects.mockResolvedValue([
    project,
    { ...project, id: "proj_2", name: "Second", deployment: { productionUrl: "" } },
  ])
})

function collectKeys(value: unknown, keys: string[] = []): string[] {
  if (Array.isArray(value)) {
    for (const item of value) collectKeys(item, keys)
  } else if (value && typeof value === "object") {
    for (const [key, child] of Object.entries(value)) {
      keys.push(key)
      collectKeys(child, keys)
    }
  }
  return keys
}

describe("loadCampaignSubjectContext", () => {
  it("resolves the business surface and every bounded business fact", async () => {
    const context = await loadCampaignSubjectContext(request)

    expect(context.surface).toBe("business")
    expect(context.businessId).toBe("biz_1")
    expect(context.business?.name).toBe("Northwind Coffee")
    expect(context.applications[0]).toMatchObject({ name: "Website", hostVerified: true })
    expect(context.members[0]).toMatchObject({ name: "Ada", email: "ada@example.com", role: "owner" })
    expect(context.verifiedDomains[0].hostname).toBe("northwind.coffee")
    expect(context.growth.packages[0].packageName).toBe("Growth")
    expect(context.growth.blog[0].title).toBe("Hello")
    expect(context.campaignHistory[0].id).toBe("adreq_0")
    expect(context.otherProjects.map((item) => item.id)).toEqual(["proj_2"])
    expect(context.analytics?.sessions).toBe(12)
    expect(context.seo?.findings[0].title).toBe("Meta description")
    expect(context.profile?.website?.pagesRead).toBe(3)
    expect(context.profile?.assessment?.priorities[0].title).toBe("Repeat orders")
    expect(context.redaction.exclusions.length).toBeGreaterThan(0)
  })

  it("keeps a project-surface request on its own facts, with no business fields", async () => {
    const context = await loadCampaignSubjectContext({
      ...request,
      purchaseSurface: "project",
      businessId: undefined,
    } as AdCampaignRequestDoc)

    expect(context.surface).toBe("project")
    expect(context.businessId).toBeNull()
    expect(context.business).toBeNull()
    expect(context.applications).toHaveLength(0)
    expect(context.members).toHaveLength(0)
    expect(context.project?.name).toBe("Northwind Coffee")
    expect(businessesCol).not.toHaveBeenCalled()
  })

  it("infers the surface for a request written before provenance existed", async () => {
    const oldRequest = {
      ...request,
      purchaseSurface: undefined,
      businessId: undefined,
    } as AdCampaignRequestDoc

    const business = await loadCampaignSubjectContext(oldRequest)
    expect(business.surface).toBe("business")
    expect(business.businessId).toBe("biz_1")

    businessIdForProject.mockResolvedValue(null)
    const projectOnly = await loadCampaignSubjectContext(oldRequest)
    expect(projectOnly.surface).toBe("project")
    expect(projectOnly.businessId).toBeNull()
  })

  it("never emits a credential-shaped key", async () => {
    const context = await loadCampaignSubjectContext(request)
    const keys = collectKeys(context)
    expect(keys.join(" ")).not.toMatch(/password|token|secret|apiKey|hash|visitorId|sessionId/i)
  })

  it("returns null analytics and SEO without losing the rest of the context", async () => {
    getProductAnalytics.mockRejectedValue(new Error("analytics down"))
    getLatestSeoAudit.mockRejectedValue(new Error("seo down"))

    const context = await loadCampaignSubjectContext(request)

    expect(context.analytics).toBeNull()
    expect(context.seo).toBeNull()
    expect(context.business?.name).toBe("Northwind Coffee")
    expect(context.members).toHaveLength(1)
  })
})
