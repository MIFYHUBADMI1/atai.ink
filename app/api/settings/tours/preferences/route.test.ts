import { beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  user: vi.fn(),
  findOne: vi.fn(),
  updateOne: vi.fn(),
}))

vi.mock("@/lib/auth/session", () => ({ requireUser: mocks.user }))
vi.mock("@/lib/db/collections", () => ({
  usersCol: async () => ({ findOne: mocks.findOne, updateOne: mocks.updateOne }),
}))
vi.mock("@/lib/api/respond", () => ({
  ok: (data: unknown) => Response.json({ ok: true, data }),
  fail: (code: string, message: string, status = 400) =>
    Response.json({ ok: false, error: { code, message } }, { status }),
  handleRouteError: (_stage: string, error: { code?: string; status?: number }) =>
    Response.json({ ok: false, error: { code: error.code ?? "ERROR" } }, { status: error.status ?? 500 }),
}))

import { GET, PATCH } from "@/app/api/settings/tours/preferences/route"

const patch = (value: unknown) =>
  new Request("http://localhost/api/settings/tours/preferences", {
    method: "PATCH",
    body: JSON.stringify(value),
    headers: { "Content-Type": "application/json" },
  })

beforeEach(() => {
  vi.resetAllMocks()
  mocks.user.mockResolvedValue({ id: "u1" })
  mocks.findOne.mockResolvedValue({})
  mocks.updateOne.mockResolvedValue({ modifiedCount: 1 })
})

describe("GET /api/settings/tours/preferences", () => {
  it("defaults to showing prompts", async () => {
    const response = await GET()

    expect(response.status).toBe(200)
    expect((await response.json()).data.preferences).toEqual({ showPrompts: true })
  })

  it("reads an explicit off", async () => {
    mocks.findOne.mockResolvedValue({ tourPreferences: { showPrompts: false } })

    const response = await GET()

    expect((await response.json()).data.preferences).toEqual({ showPrompts: false })
  })

  it("refuses without a session", async () => {
    mocks.user.mockRejectedValue({ code: "UNAUTHORIZED", status: 401 })

    const response = await GET()

    expect(response.status).toBe(401)
  })
})

describe("PATCH /api/settings/tours/preferences", () => {
  it("writes the switch on the founder's own document", async () => {
    const response = await PATCH(patch({ showPrompts: false }))

    expect(response.status).toBe(200)
    expect((await response.json()).data.preferences).toEqual({ showPrompts: false })
    const [filter, update] = mocks.updateOne.mock.calls[0]
    expect(filter).toEqual({ id: "u1" })
    expect(update.$set["tourPreferences.showPrompts"]).toBe(false)
  })

  it("rejects a non-boolean", async () => {
    const response = await PATCH(patch({ showPrompts: "off" }))

    expect(response.status).toBe(422)
    expect(mocks.updateOne).not.toHaveBeenCalled()
  })

  it("rejects an extra field", async () => {
    const response = await PATCH(patch({ showPrompts: true, userId: "u9" }))

    expect(response.status).toBe(422)
    expect(mocks.updateOne).not.toHaveBeenCalled()
  })

  it("refuses without a session", async () => {
    mocks.user.mockRejectedValue({ code: "UNAUTHORIZED", status: 401 })

    const response = await PATCH(patch({ showPrompts: true }))

    expect(response.status).toBe(401)
    expect(mocks.updateOne).not.toHaveBeenCalled()
  })
})
