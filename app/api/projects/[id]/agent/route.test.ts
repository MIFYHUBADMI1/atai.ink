import { beforeEach, describe, expect, it, vi } from "vitest"

const h = vi.hoisted(() => ({
  user: vi.fn(),
  followup: vi.fn(),
  authorizeTeam: vi.fn(),
}))

vi.mock("@/lib/auth/session", () => ({ requireUser: h.user }))
vi.mock("@/lib/projects/project-actions", () => ({ sendProjectFollowup: h.followup }))
vi.mock("@/lib/logging/logger", () => ({ logger: { warn: vi.fn(), error: vi.fn() } }))
vi.mock("@/lib/billing/entitlements/require", () => ({
  authorizeSpecialistTeam: h.authorizeTeam,
  entitlementDenial: (check: { allowed?: boolean; code?: string; reason?: string } | null) =>
    check && !check.allowed ? { code: check.code, message: check.reason } : null,
}))

import { POST } from "./route"

const context = { params: Promise.resolve({ id: "p1" }) }
const request = () =>
  new Request("http://localhost/api/projects/p1/agent", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ prompt: "Add a footer" }),
  })

beforeEach(() => {
  vi.clearAllMocks()
  h.user.mockResolvedValue({ id: "u1" })
  h.authorizeTeam.mockResolvedValue({ allowed: true })
  h.followup.mockResolvedValue({
    ok: true,
    status: 200,
    code: "OK",
    buildRunId: "run-1",
    creditsCharged: 100,
    tier: "medium",
  })
})

describe("POST /api/projects/[id]/agent — specialist team entitlement", () => {
  it("refuses a plan without the specialist team before starting a paid edit", async () => {
    h.authorizeTeam.mockResolvedValueOnce({
      allowed: false,
      code: "NO_TEAMS",
      reason: "Specialist teams require Premium Starter or higher.",
    })

    const res = await POST(request(), context)

    expect(res.status).toBe(402)
    await expect(res.json()).resolves.toMatchObject({ error: { code: "NO_TEAMS" } })
    expect(h.followup).not.toHaveBeenCalled()
  })

  it("starts the edit when the team is included", async () => {
    const res = await POST(request(), context)

    expect(res.status).toBe(200)
    expect(h.authorizeTeam).toHaveBeenCalledWith("u1")
    expect(h.followup).toHaveBeenCalledWith("u1", "p1", "Add a footer")
  })
})
