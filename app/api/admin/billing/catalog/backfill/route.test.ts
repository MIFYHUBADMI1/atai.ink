import { beforeEach, describe, expect, it, vi } from "vitest"
import { AppError } from "@/lib/errors"

const mocks = vi.hoisted(() => ({
  requireAdmin: vi.fn(),
  ensureCommercialCatalogSeeded: vi.fn(),
  bumpCustomerCatalogRevision: vi.fn(),
}))

vi.mock("@/lib/auth/session", () => ({ requireAdmin: mocks.requireAdmin }))
vi.mock("@/lib/billing/catalog/seed", () => ({
  ensureCommercialCatalogSeeded: mocks.ensureCommercialCatalogSeeded,
}))
vi.mock("@/lib/billing/catalog/revision", () => ({
  bumpCustomerCatalogRevision: mocks.bumpCustomerCatalogRevision,
}))

import { POST } from "./route"

describe("POST /api/admin/billing/catalog/backfill", () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it("refuses non-admin callers before touching the catalog", async () => {
    mocks.requireAdmin.mockRejectedValue(
      new AppError("UNAUTHORIZED", "Admin access required.", 403),
    )

    const response = await POST()
    expect(response.status).toBe(403)
    expect(mocks.ensureCommercialCatalogSeeded).not.toHaveBeenCalled()
    expect(mocks.bumpCustomerCatalogRevision).not.toHaveBeenCalled()
  })

  it("runs the repair and bumps the customer revision", async () => {
    mocks.requireAdmin.mockResolvedValue({ id: "admin_1" } as never)
    mocks.ensureCommercialCatalogSeeded.mockResolvedValue({
      mode: "apply",
      products: { planned: 5, created: 0, existing: 5 },
      versions: { planned: 5, created: 0, existing: 5 },
      backfill: { versionsUpdated: 2, state: "existing" },
    })
    mocks.bumpCustomerCatalogRevision.mockResolvedValue(9)

    const response = await POST()
    expect(response.status).toBe(200)
    const body = await response.json()
    expect(body.data.revision).toBe(9)
    expect(body.data.report.backfill.versionsUpdated).toBe(2)
    expect(mocks.ensureCommercialCatalogSeeded).toHaveBeenCalledTimes(1)
    expect(mocks.bumpCustomerCatalogRevision).toHaveBeenCalledTimes(1)
  })
})
