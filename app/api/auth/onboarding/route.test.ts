import { beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  requireUser: vi.fn(),
  usersCol: vi.fn(),
  getProject: vi.fn(),
  getCustomerCatalogSnapshot: vi.fn(),
}))

vi.mock("@/lib/auth/session", () => ({ requireUser: mocks.requireUser }))
vi.mock("@/lib/db/collections", () => ({ usersCol: mocks.usersCol }))
vi.mock("@/lib/store/store", () => ({ store: { getProject: mocks.getProject } }))
vi.mock("@/lib/billing/catalog/customer-catalog", () => ({
  getCustomerCatalogSnapshot: mocks.getCustomerCatalogSnapshot,
}))

import { POST } from "./route"

type Doc = { id: string; onboarding: Record<string, unknown>; updatedAt?: number }

function applySet(doc: Doc, set: Record<string, unknown>) {
  for (const [path, value] of Object.entries(set)) {
    if (path.startsWith("onboarding.")) {
      doc.onboarding[path.slice("onboarding.".length)] = value
    } else {
      ;(doc as Record<string, unknown>)[path] = value
    }
  }
}

function request(body: unknown) {
  return new Request("http://localhost/api/auth/onboarding", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  })
}

let doc: Doc
let collection: { updateOne: ReturnType<typeof vi.fn> }

beforeEach(() => {
  vi.resetAllMocks()
  doc = { id: "user_1", onboarding: {} }
  collection = {
    updateOne: vi.fn(async (_query: unknown, update: { $set: Record<string, unknown> }) => {
      applySet(doc, update.$set)
      return { acknowledged: true }
    }),
  }
  mocks.requireUser.mockResolvedValue({ id: doc.id, onboarding: {} })
  mocks.usersCol.mockResolvedValue(collection)
  mocks.getProject.mockResolvedValue({ id: "proj_1", userId: doc.id })
  mocks.getCustomerCatalogSnapshot.mockResolvedValue({
    plans: [
      { id: "free_plan", priceUSD: 0, active: true },
      { id: "growth", priceUSD: 89, active: true },
    ],
  })
})

describe("POST /api/auth/onboarding", () => {
  it("writes only the fields present in the request", async () => {
    const response = await POST(request({ role: "founder" }))

    expect(response.status).toBe(200)
    const update = collection.updateOne.mock.calls[0][1] as { $set: Record<string, unknown> }
    expect(Object.keys(update.$set).sort()).toEqual(["onboarding.role", "updatedAt"])
    expect(doc.onboarding.role).toBe("founder")
  })

  it("preserves both answers when overlapping partial saves finish out of order", async () => {
    await Promise.all([
      POST(request({ role: "founder" })),
      POST(request({ revenueTarget: "10k_50k" })),
    ])

    expect(doc.onboarding.role).toBe("founder")
    expect(doc.onboarding.revenueTarget).toBe("10k_50k")
  })

  it("does not wipe an earlier answer when a later request omits it", async () => {
    await POST(request({ role: "founder" }))
    mocks.requireUser.mockResolvedValue({ id: doc.id, onboarding: {} })
    await POST(request({ revenueTarget: "10k_50k" }))

    expect(doc.onboarding.role).toBe("founder")
    expect(doc.onboarding.revenueTarget).toBe("10k_50k")
  })

  it("keeps a selected plan supplied after checkout", async () => {
    await POST(request({ selectedPlanId: "growth" }))

    expect(doc.onboarding.selectedPlanId).toBe("growth")
    expect(doc.onboarding.planConfirmedAt).toBeUndefined()
  })

  it("confirms any free plan the catalog defines", async () => {
    await POST(request({ selectedPlanId: "free_plan" }))

    expect(doc.onboarding.selectedPlanId).toBe("free_plan")
    expect(doc.onboarding.planConfirmedAt).toEqual(expect.any(Number))
  })

  it("refuses dismissed and activated in the same request", async () => {
    const response = await POST(request({ dismissed: true, activated: true, destination: "/project/proj_1/collaborate" }))

    expect(response.status).toBe(422)
    expect(collection.updateOne).not.toHaveBeenCalled()
  })

  it("validates the boolean flags", async () => {
    const dismissed = await POST(request({ dismissed: "yes" }))
    const activated = await POST(request({ activated: "yes" }))

    expect(dismissed.status).toBe(422)
    expect(activated.status).toBe(422)
    expect(collection.updateOne).not.toHaveBeenCalled()
  })

  it("requires a project destination for activation", async () => {
    const response = await POST(request({ activated: true }))

    expect(response.status).toBe(422)
    expect(collection.updateOne).not.toHaveBeenCalled()
  })

  it("refuses a destination outside the project surface", async () => {
    const response = await POST(request({ activated: true, destination: "/admin" }))

    expect(response.status).toBe(422)
    expect(mocks.getProject).not.toHaveBeenCalled()
  })

  it("refuses activation for a project the caller does not own", async () => {
    mocks.getProject.mockResolvedValue({ id: "proj_1", userId: "someone_else" })

    const response = await POST(request({ activated: true, destination: "/project/proj_1/collaborate" }))

    expect(response.status).toBe(422)
    expect(collection.updateOne).not.toHaveBeenCalled()
  })

  it("sets completedAt only for an owned project activation", async () => {
    const response = await POST(request({ activated: true, destination: "/project/proj_1/collaborate" }))

    expect(response.status).toBe(200)
    expect(doc.onboarding.completedAt).toEqual(expect.any(Number))
    expect(doc.onboarding.destination).toBe("/project/proj_1/collaborate")
    expect(mocks.getProject).toHaveBeenCalledWith("proj_1")
  })

  it("refuses a destination without activation", async () => {
    const response = await POST(request({ destination: "/project/proj_1/collaborate" }))

    expect(response.status).toBe(422)
    expect(collection.updateOne).not.toHaveBeenCalled()
  })

  it("refuses to dismiss onboarding before a plan is chosen", async () => {
    const response = await POST(request({ dismissed: true }))

    expect(response.status).toBe(422)
    expect(collection.updateOne).not.toHaveBeenCalled()
  })

  it("allows dismissal when the request names a plan", async () => {
    const response = await POST(request({ dismissed: true, selectedPlanId: "free_plan" }))

    expect(response.status).toBe(200)
    expect(doc.onboarding.dismissedAt).toEqual(expect.any(Number))
    expect(doc.onboarding.selectedPlanId).toBe("free_plan")
  })

  it("keeps the first dismissal timestamp", async () => {
    doc.onboarding.dismissedAt = 123
    doc.onboarding.selectedPlanId = "free_plan"
    mocks.requireUser.mockResolvedValue({
      id: doc.id,
      onboarding: { dismissedAt: 123, selectedPlanId: "free_plan" },
    })

    await POST(request({ dismissed: true }))

    expect(doc.onboarding.dismissedAt).toBe(123)
  })
})
