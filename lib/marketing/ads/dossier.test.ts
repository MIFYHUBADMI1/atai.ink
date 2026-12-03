import { beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("server-only", () => ({}))

const {
  store,
  usersCol,
  readValuePropositionText,
  readCombinedMarketingPlan,
  listAdsKitDrafts,
  getAdStrategy,
  listActivities,
  listPerformance,
  listAdRequestEventsById,
  loadCampaignSubjectContext,
} = await vi.hoisted(() => ({
  store: { getProject: vi.fn() },
  usersCol: vi.fn(),
  readValuePropositionText: vi.fn(() => ""),
  readCombinedMarketingPlan: vi.fn(() => ""),
  listAdsKitDrafts: vi.fn(async () => []),
  getAdStrategy: vi.fn(async () => null),
  listActivities: vi.fn(async () => []),
  listPerformance: vi.fn(async () => []),
  listAdRequestEventsById: vi.fn(async () => []),
  loadCampaignSubjectContext: vi.fn(),
}))

vi.mock("@/lib/store/store", () => ({ store }))
vi.mock("@/lib/db/collections", () => ({ usersCol }))
vi.mock("@/lib/analysis/plan-sections", () => ({ readValuePropositionText, readCombinedMarketingPlan }))
vi.mock("@/lib/marketing/studio/ads-kit", () => ({ listAdsKitDrafts }))
vi.mock("./strategy", () => ({ getAdStrategy }))
vi.mock("./operations", () => ({ listActivities, listPerformance }))
vi.mock("./requests", () => ({ listAdRequestEventsById }))
vi.mock("./request-shared", () => ({ AD_ESTIMATE_DISCLAIMER: "Estimates are not guarantees." }))
vi.mock("./business-context", () => ({ loadCampaignSubjectContext }))

import { buildCampaignDossier, buildFallbackDossier, dossierToHtml } from "@/lib/marketing/ads/dossier"
import type { CampaignSubjectContext } from "@/lib/marketing/ads/business-context"
import type { AdCampaignRequestDoc } from "@/lib/types/ads"

const context: CampaignSubjectContext = {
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
    exclusions: ["Passwords and authentication secrets", "API keys, runtime keys and domain-verification tokens"],
    note: "Included only to tailor this campaign.",
  },
}

const request = {
  id: "adreq_1",
  userId: "user_1",
  projectId: "proj_1",
  status: "submitted",
  priority: "normal",
  executionMode: "manual",
  business: { name: "Northwind Coffee", liveUrl: "https://northwind.coffee" },
  promote: { goals: [], pitch: "Pitch", context: "" },
  audience: {},
  preferences: {},
  assets: [],
  creation: {},
  submittedAt: 1,
  updatedAt: 1,
  createdAt: 1,
} as unknown as AdCampaignRequestDoc

beforeEach(() => {
  vi.clearAllMocks()
  store.getProject.mockResolvedValue({
    id: "proj_1",
    name: "Northwind Coffee",
    state: "deployed",
    idea: "A roastery.",
    deployment: { productionUrl: "https://northwind.coffee" },
    sourceUrl: "",
  })
  usersCol.mockResolvedValue({ findOne: vi.fn(async () => ({ id: "user_1", name: "Ada", email: "ada@example.com" })) })
  loadCampaignSubjectContext.mockResolvedValue(context)
})

describe("buildCampaignDossier", () => {
  it("carries the subject, the business context and the redaction manifest", async () => {
    const dossier = await buildCampaignDossier(request)

    expect(dossier.subject).toEqual({
      surface: "business",
      businessId: "biz_1",
      label: "Northwind Coffee",
      url: "https://northwind.coffee",
    })
    expect(dossier.businessContext).toBe(context)
    expect(dossier.redaction.exclusions).toContain("Passwords and authentication secrets")
  })

  it("still builds when the subject context cannot be read", async () => {
    loadCampaignSubjectContext.mockRejectedValue(new Error("context down"))

    const dossier = await buildCampaignDossier(request)

    expect(dossier.subject).toMatchObject({ surface: "project", label: "Northwind Coffee" })
    expect(dossier.businessContext).toBeNull()
    expect(dossier.redaction.exclusions).toEqual([])
  })

  it("does not throw when the stored request has no business block", async () => {
    loadCampaignSubjectContext.mockRejectedValue(new Error("context down"))
    const legacy = { ...request, business: undefined } as unknown as AdCampaignRequestDoc

    const dossier = await buildCampaignDossier(legacy)

    expect(dossier.subject).toEqual({ surface: "project", businessId: null, label: "", url: "" })
    expect(dossier.businessContext).toBeNull()
  })
})

describe("buildFallbackDossier", () => {
  it("returns a loadable dossier without enrichment", () => {
    const dossier = buildFallbackDossier(request)

    expect(dossier.subject).toEqual({
      surface: "project",
      businessId: null,
      label: "Northwind Coffee",
      url: "https://northwind.coffee",
    })
    expect(dossier.businessContext).toBeNull()
    expect(dossier.timeline).toEqual([])
    expect(dossier.activities).toEqual([])
    expect(dossier.performance).toEqual([])
    expect(dossier.redaction.exclusions).toEqual([])
  })
})

describe("dossierToHtml", () => {
  it("renders the business brief, analytics and the never-shared list", async () => {
    const html = dossierToHtml(await buildCampaignDossier(request))

    expect(html).toContain("Northwind Coffee")
    expect(html).toContain("Analytics")
    expect(html).toContain("Sessions")
    expect(html).toContain("What Atai never shares")
    expect(html).toContain("Passwords and authentication secrets")
    expect(html).not.toMatch(/passwordHash|apiKey|secretKey/)
  })
})
