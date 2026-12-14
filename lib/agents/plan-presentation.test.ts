import { beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("server-only", () => ({}))

const h = vi.hoisted(() => ({
  findOne: vi.fn(),
  catalog: vi.fn(),
}))

vi.mock("@/lib/db/collections", () => ({
  subscriptionRecordsCol: async () => ({ findOne: h.findOne }),
}))
vi.mock("@/lib/billing/catalog/customer-catalog", () => ({
  getCustomerCatalogSnapshot: h.catalog,
}))

import { getAgentPlanPresentation } from "./plan-presentation"

const agentLimits = (included: boolean) => ({
  agents: { start: included, scout: included, optimize: included, watch: included, brief: included },
  availability: { agents: true },
})

describe("getAgentPlanPresentation", () => {
  beforeEach(() => {
    h.findOne.mockReset()
    h.catalog.mockReset()
    h.findOne.mockResolvedValue({ commercialPlanId: "scale", planName: "Scale" })
  })

  it("uses the published plan names and marks the current plan", async () => {
    h.catalog.mockResolvedValue({
      plans: [
        {
          id: "premium_starter",
          commercialPlanId: "premium_starter",
          name: "Atai Pro",
          priceUSD: 74.99,
          sellable: true,
          limits: agentLimits(false),
        },
        {
          id: "scale",
          commercialPlanId: "scale",
          name: "Scale",
          priceUSD: 199.99,
          sellable: true,
          limits: agentLimits(true),
        },
      ],
    })

    const presentation = await getAgentPlanPresentation("u1")

    expect(presentation.plans?.map((plan) => plan.name)).toEqual(["Atai Pro", "Scale"])
    expect(presentation.plans?.find((plan) => plan.current)?.name).toBe("Scale")
    expect(presentation.requiredPlan).toBe("Scale")
    expect(presentation.currentPlan).toBe("Scale")
  })

  it("does not offer a retired plan in the unlock ladder", async () => {
    h.catalog.mockResolvedValue({
      plans: [
        {
          id: "legacy",
          commercialPlanId: "legacy",
          name: "Legacy",
          priceUSD: 9.99,
          sellable: false,
          limits: agentLimits(true),
        },
        {
          id: "scale",
          commercialPlanId: "scale",
          name: "Scale",
          priceUSD: 199.99,
          sellable: true,
          limits: agentLimits(true),
        },
      ],
    })

    const presentation = await getAgentPlanPresentation("u1")

    expect(presentation.plans?.map((plan) => plan.name)).toEqual(["Scale"])
  })
})
