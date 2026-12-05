import { describe, it, expect, vi, beforeEach, afterEach } from "vitest"
import { filterUnlaunchedFeatures } from "./commercial-plans"

describe("commercial-plans catalog", () => {
  const ENV_KEYS = [
    "DODO_COMMERCIAL_PRODUCT_EXPLORER",
    "DODO_COMMERCIAL_PRODUCT_STARTER",
    "DODO_COMMERCIAL_PRODUCT_PREMIUM_STARTER",
    "DODO_COMMERCIAL_PRODUCT_GROWTH",
    "DODO_COMMERCIAL_PRODUCT_SCALE",
    "DODO_COMMERCIAL_PRODUCT_ENTERPRISE",
    "DODO_COMMERCIAL_PRODUCT_STARTER_ANNUAL",
    "DODO_COMMERCIAL_PRODUCT_PREMIUM_STARTER_ANNUAL",
    "DODO_COMMERCIAL_PRODUCT_GROWTH_ANNUAL",
    "DODO_COMMERCIAL_PRODUCT_SCALE_ANNUAL",
  ]

  beforeEach(() => {
    for (const k of ENV_KEYS) delete process.env[k]
  })
  afterEach(() => {
    for (const k of ENV_KEYS) delete process.env[k]
    vi.resetModules()
  })

  it("returns the six commercial plans in display order", async () => {
    const { getCommercialPlans } = await import("./commercial-plans")
    const ids = getCommercialPlans().map((p) => p.id)
    expect(ids).toEqual(["explorer", "starter", "premium_starter", "growth", "scale", "enterprise"])
  })

  it("marks Explorer as free/available and Enterprise as custom/contact", async () => {
    const { getCommercialPlanById } = await import("./commercial-plans")
    const explorer = getCommercialPlanById("explorer")!
    expect(explorer.priceUSD).toBe(0)
    expect(explorer.purchaseState).toBe("available")
    // Credit grants are final; customer copy never says "provisional".
    expect(explorer.provisionalCredits).toBe(false)

    const enterprise = getCommercialPlanById("enterprise")!
    expect(enterprise.custom).toBe(true)
    expect(enterprise.purchaseState).toBe("contact")
  })

  it("defaults paid plans to 'available' — checkout provisions the product on demand", async () => {
    const { getCommercialPlanById } = await import("./commercial-plans")
    for (const id of ["starter", "premium_starter", "growth", "scale"]) {
      const plan = getCommercialPlanById(id)!
      expect(plan.purchaseState).toBe("available")
      expect(plan.dodoProductId).toBeUndefined()
    }
  })

  it("prices every tier at the published rate and monthly grant", async () => {
    const { getCommercialPlanById } = await import("./commercial-plans")
    expect(getCommercialPlanById("starter")).toMatchObject({
      priceUSD: 20,
      annualPriceUSD: 220,
      mirrorCredits: 24_000,
    })
    expect(getCommercialPlanById("premium_starter")).toMatchObject({
      priceUSD: 89.99,
      annualPriceUSD: 989.89,
      mirrorCredits: 117_000,
    })
    expect(getCommercialPlanById("growth")).toMatchObject({
      priceUSD: 199.99,
      annualPriceUSD: 2199.89,
      mirrorCredits: 360_000,
    })
    expect(getCommercialPlanById("scale")).toMatchObject({
      priceUSD: 499.99,
      annualPriceUSD: 5499.89,
      mirrorCredits: 1_000_000,
    })
  })

  it("flags Growth as the popular plan", async () => {
    const { getCommercialPlanById } = await import("./commercial-plans")
    expect(getCommercialPlanById("growth")!.popular).toBe(true)
  })

  it("reads the per-plan Dodo product env var", async () => {
    process.env.DODO_COMMERCIAL_PRODUCT_STARTER = "prod_starter_xyz"
    const { getCommercialDodoProductId } = await import("./commercial-plans")
    expect(getCommercialDodoProductId("starter")).toBe("prod_starter_xyz")
  })

  it("marks a plan 'available' once its Dodo product is provisioned", async () => {
    process.env.DODO_COMMERCIAL_PRODUCT_SCALE = "prod_scale_1"
    vi.resetModules()
    const { getCommercialPlanById, resolveCommercialPlanByDodoProductId } = await import("./commercial-plans")
    const scale = getCommercialPlanById("scale")!
    expect(scale.dodoProductId).toBe("prod_scale_1")
    expect(scale.purchaseState).toBe("available")
    expect(resolveCommercialPlanByDodoProductId("prod_scale_1")?.id).toBe("scale")
  })

  it("reads the annual product env var separately from monthly", async () => {
    process.env.DODO_COMMERCIAL_PRODUCT_GROWTH = "prod_growth_m"
    process.env.DODO_COMMERCIAL_PRODUCT_GROWTH_ANNUAL = "prod_growth_y"
    vi.resetModules()
    const { getCommercialDodoProductId } = await import("./commercial-plans")
    expect(getCommercialDodoProductId("growth")).toBe("prod_growth_m")
    expect(getCommercialDodoProductId("growth", "annual")).toBe("prod_growth_y")
  })

  it("annual is purchasable without a pre-provisioned product when an annual price exists", async () => {
    process.env.DODO_COMMERCIAL_PRODUCT_GROWTH = "prod_growth_m"
    vi.resetModules()
    const { getCommercialPlanById } = await import("./commercial-plans")
    const growth = getCommercialPlanById("growth")!
    expect(growth.purchaseState).toBe("available")
    expect(growth.annualPurchaseState).toBe("available")
    expect(growth.annualDodoProductId).toBeUndefined()
  })

  it("annual becomes purchasable once its product exists", async () => {
    process.env.DODO_COMMERCIAL_PRODUCT_GROWTH = "prod_growth_m"
    process.env.DODO_COMMERCIAL_PRODUCT_GROWTH_ANNUAL = "prod_growth_y"
    vi.resetModules()
    const { getCommercialPlanById } = await import("./commercial-plans")
    const growth = getCommercialPlanById("growth")!
    expect(growth.annualPurchaseState).toBe("available")
    expect(growth.annualDodoProductId).toBe("prod_growth_y")
    expect(growth.annualPriceUSD).toBe(2199.89)
  })

  it("resolveCommercialProduct maps monthly and annual ids back to plan + cycle", async () => {
    process.env.DODO_COMMERCIAL_PRODUCT_STARTER = "prod_starter_m"
    process.env.DODO_COMMERCIAL_PRODUCT_STARTER_ANNUAL = "prod_starter_y"
    vi.resetModules()
    const { resolveCommercialProduct } = await import("./commercial-plans")
    expect(resolveCommercialProduct("prod_starter_m")).toMatchObject({ billingCycle: "monthly" })
    expect(resolveCommercialProduct("prod_starter_m")?.plan.id).toBe("starter")
    expect(resolveCommercialProduct("prod_starter_y")).toMatchObject({ billingCycle: "annual" })
    expect(resolveCommercialProduct("prod_starter_y")?.plan.id).toBe("starter")
    expect(resolveCommercialProduct("prod_legacy_unknown")).toBeUndefined()
    expect(resolveCommercialProduct(undefined)).toBeUndefined()
  })

  it("hard rule #3: filterUnlaunchedFeatures drops gated capabilities", () => {
    const features = [
      "Premium AI co-founder",
      "Autonomous agents (start, scout, optimize)",
      "SEO & content marketing",
      "Marketing automation across channels",
      "Knowledge base for customers",
      "Priority compute",
    ]
    const availability = { agents: false, marketingAutomation: false, knowledgeBase: false }
    const filtered = filterUnlaunchedFeatures(features, availability)
    expect(filtered).toEqual(["Premium AI co-founder", "SEO & content marketing", "Priority compute"])
  })

  it("does not drop features when their capability is launched", () => {
    const features = ["Autonomous agents", "Marketing automation", "Knowledge base"]
    const availability = { agents: true, marketingAutomation: true, knowledgeBase: true }
    const filtered = filterUnlaunchedFeatures(features, availability)
    expect(filtered).toHaveLength(3)
  })
})
