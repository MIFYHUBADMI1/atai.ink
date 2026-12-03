import { beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("server-only", () => ({}))

const { store, cryptoId, adCampaignRequestsCol, adRequestEventsCol, ensureAdsIndexes, logger } =
  await vi.hoisted(() => ({
    store: { getProject: vi.fn() },
    cryptoId: vi.fn(() => "abc123"),
    adCampaignRequestsCol: vi.fn(),
    adRequestEventsCol: vi.fn(),
    ensureAdsIndexes: vi.fn(async () => {}),
    logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
  }))

vi.mock("@/lib/store/store", () => ({ store, cryptoId }))
vi.mock("@/lib/db/ads-collections", () => ({
  adCampaignRequestsCol,
  adRequestEventsCol,
  ensureAdsIndexes,
}))
vi.mock("@/lib/logging/logger", () => ({ logger }))

import { createAdRequest } from "@/lib/marketing/ads/requests"
import type { AdCampaignRequestDoc, AdRequestSubmission } from "@/lib/types/ads"

const submission: AdRequestSubmission = {
  business: {
    name: "Northwind Coffee",
    liveUrl: "https://northwind.coffee",
    description: "",
    industry: "",
    targetAudience: "",
    mainProduct: "",
    location: "",
    contact: "",
    socialLinks: [],
    pricingInfo: "",
    stage: "",
  },
  promote: { goals: ["Acquire customers"], pitch: "We roast beans in Leeds.", context: "" },
  audience: {
    who: "",
    ageRange: "",
    countries: "",
    regions: "",
    interests: "",
    customerType: "",
    problems: "",
    profile: "",
  },
  preferences: {
    objective: "Acquire customers",
    channels: ["Instagram"],
    duration: "14 days",
    startDate: "",
    frequency: "",
    contentFormat: "",
    brandVoice: "",
    callToAction: "",
    budgetNote: "",
    instructions: "",
  },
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
}

let existing: AdCampaignRequestDoc | null = null
let inserted: AdCampaignRequestDoc[] = []
const requestsCol = {
  findOne: vi.fn(async () => existing),
  insertOne: vi.fn(async (doc: AdCampaignRequestDoc) => {
    inserted.push(doc)
  }),
}
const eventsCol = { insertOne: vi.fn(async () => undefined) }

beforeEach(() => {
  vi.clearAllMocks()
  existing = null
  inserted = []
  adCampaignRequestsCol.mockResolvedValue(requestsCol)
  adRequestEventsCol.mockResolvedValue(eventsCol)
  store.getProject.mockResolvedValue({ id: "proj_1", userId: "user_1" })
})

describe("createAdRequest provenance", () => {
  it("stores the surface and business id on a new request", async () => {
    const doc = await createAdRequest({
      userId: "user_1",
      projectId: "proj_1",
      idempotencyKey: "key_123456",
      submission,
      surface: "business",
      businessId: "biz_1",
    })

    expect(doc.purchaseSurface).toBe("business")
    expect(doc.businessId).toBe("biz_1")
    expect(inserted).toHaveLength(1)
    expect(inserted[0]).toMatchObject({ purchaseSurface: "business", businessId: "biz_1" })
  })

  it("returns the original on a retry and never rewrites its provenance", async () => {
    const original = {
      id: "adreq_1",
      userId: "user_1",
      projectId: "proj_1",
      purchaseSurface: "project",
    } as AdCampaignRequestDoc
    existing = original

    const doc = await createAdRequest({
      userId: "user_1",
      projectId: "proj_1",
      idempotencyKey: "key_123456",
      submission,
      surface: "business",
      businessId: "biz_1",
    })

    expect(doc).toBe(original)
    expect(inserted).toHaveLength(0)
    expect(original.purchaseSurface).toBe("project")
    expect(original.businessId).toBeUndefined()
  })
})
