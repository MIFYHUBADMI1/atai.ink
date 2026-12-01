import { beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  requireUser: vi.fn(),
  getProject: vi.fn(),
  getProductAnalytics: vi.fn(),
  getProductComparison: vi.fn(),
  getProductFunnel: vi.fn(),
  getProductRetention: vi.fn(),
  getProductTimeline: vi.fn(),
  getProductEventRows: vi.fn(),
}))

vi.mock("@/lib/auth/session", () => ({ requireUser: mocks.requireUser }))
vi.mock("@/lib/store/store", () => ({ store: { getProject: mocks.getProject } }))
vi.mock("@/lib/analytics/product/service", () => ({
  getProductAnalytics: mocks.getProductAnalytics,
  getProductComparison: mocks.getProductComparison,
  getProductFunnel: mocks.getProductFunnel,
  getProductRetention: mocks.getProductRetention,
  getProductTimeline: mocks.getProductTimeline,
  getProductEventRows: mocks.getProductEventRows,
}))

import { GET } from "./route"

function summary() {
  return { windowDays: 30, sessions: 2, visitors: 2, channels: [{ channel: "organic", sessions: 2, visitors: 2 }] }
}

describe("GET /api/projects/[id]/analytics", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.requireUser.mockResolvedValue({ id: "user_1" })
    mocks.getProject.mockResolvedValue({ id: "proj_1", userId: "user_1" })
    mocks.getProductAnalytics.mockResolvedValue(summary())
    mocks.getProductComparison.mockResolvedValue({ current: summary(), previous: summary(), comparison: { sessions: { current: 2, previous: 2, changePct: 0 } } })
    mocks.getProductFunnel.mockResolvedValue({ steps: [], overallConversionRate: 0, scope: "session", sampled: false })
    mocks.getProductRetention.mockResolvedValue({ unit: "week", periods: 6, cohorts: [], sampled: false })
    mocks.getProductTimeline.mockResolvedValue([])
    mocks.getProductEventRows.mockResolvedValue({
      sampled: false,
      since: 0,
      until: 1,
      windowDays: 30,
      events: [
        {
          timestamp: Date.UTC(2026, 10, 20),
          name: "purchase",
          kind: "conversion",
          path: "/thanks",
          channel: "paid",
          revenueMinor: 2500,
          currency: "USD",
          geo: { country: "GB", city: "London" },
        },
      ],
    })
  })

  it("returns 404 for a project the caller does not own", async () => {
    mocks.getProject.mockResolvedValue({ id: "proj_1", userId: "someone_else" })
    const response = await GET(new Request("https://atai.ink/api/projects/proj_1/analytics"), { params: Promise.resolve({ id: "proj_1" }) })
    expect(response.status).toBe(404)
    expect(mocks.getProductAnalytics).not.toHaveBeenCalled()
  })

  it("passes window and filters to the summary read", async () => {
    const response = await GET(
      new Request("https://atai.ink/api/projects/proj_1/analytics?windowDays=7&channel=paid&country=GB&compare=1"),
      { params: Promise.resolve({ id: "proj_1" }) },
    )
    const body = (await response.json()) as { ok: boolean; data: Record<string, unknown> }
    expect(response.status).toBe(200)
    expect(mocks.getProductAnalytics).toHaveBeenCalledWith("proj_1", 7, expect.any(Number), {
      channel: "paid",
      country: "GB",
    })
    expect(body.data.comparison).toBeTruthy()
  })

  it("builds a funnel from the `funnel` parameter", async () => {
    const response = await GET(
      new Request("https://atai.ink/api/projects/proj_1/analytics?funnel=page:/,event:signup&scope=visitor"),
      { params: Promise.resolve({ id: "proj_1" }) },
    )
    expect(response.status).toBe(200)
    expect(mocks.getProductFunnel).toHaveBeenCalledWith(
      "proj_1",
      [
        { type: "page", value: "/" },
        { type: "event", value: "signup" },
      ],
      expect.objectContaining({ scope: "visitor" }),
    )
  })

  it("exports raw normalized events as CSV, with no IP column", async () => {
    const response = await GET(
      new Request("https://atai.ink/api/projects/proj_1/analytics?format=csv&windowDays=30"),
      { params: Promise.resolve({ id: "proj_1" }) },
    )
    const csv = await response.text()
    expect(response.status).toBe(200)
    expect(response.headers.get("content-type")).toContain("text/csv")
    expect(response.headers.get("content-disposition")).toContain("atai-analytics-proj_1.csv")
    expect(csv.split("\n")[0]).toContain("revenueMinor")
    expect(csv.split("\n")[0]).not.toContain("ip")
    expect(csv).toContain("purchase")
    expect(csv).toContain("2500")
  })

  it("neutralizes spreadsheet formulas in a founder-controlled event name", async () => {
    mocks.getProductEventRows.mockResolvedValue({
      sampled: false,
      since: 0,
      until: 1,
      windowDays: 30,
      events: [{ timestamp: Date.UTC(2026, 10, 20), name: "=HYPERLINK(\"http://evil\")", kind: "custom", path: "/" }],
    })
    const response = await GET(
      new Request("https://atai.ink/api/projects/proj_1/analytics?format=csv"),
      { params: Promise.resolve({ id: "proj_1" }) },
    )
    const csv = await response.text()
    expect(csv).toContain("'=HYPERLINK")
  })
})
