import { beforeEach, describe, expect, it, vi } from "vitest"

const {
  requireUser,
  requireWorkspace,
  requireBusinessAccess,
  findUserByEmail,
  findUserById,
  addMember,
  listMembers,
  withMemberIdentities,
} = vi.hoisted(() => ({
    requireUser: vi.fn(),
    requireWorkspace: vi.fn(),
    requireBusinessAccess: vi.fn(),
    findUserByEmail: vi.fn(),
    findUserById: vi.fn(),
    addMember: vi.fn(),
    listMembers: vi.fn(),
    withMemberIdentities: vi.fn(async (members: unknown[]) => members),
  }))

vi.mock("@/lib/auth/session", () => ({ requireUser }))
vi.mock("@/lib/auth/users", () => ({ findUserByEmail, findUserById }))
vi.mock("@/lib/business/http", () => ({
  requireWorkspace,
  actorOf: (user: { id: string }) => ({ kind: "user", id: user.id }),
}))
vi.mock("@/lib/business/access", () => ({ requireBusinessAccess }))
vi.mock("@/lib/business/members", () => ({ addMember, listMembers }))
vi.mock("@/lib/business/member-identity", () => ({ withMemberIdentities }))

const { AppError } = await import("@/lib/errors")
const members = await import("./route")

const params = { params: Promise.resolve({ businessId: "biz_1" }) }
const post = (body: unknown) =>
  new Request("http://localhost/api", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  })

const member = {
  id: "mem_1",
  businessId: "biz_1",
  userId: "u2",
  role: "finance",
  status: "active",
  scope: { kind: "all" },
  createdAt: 1,
  updatedAt: 1,
}

beforeEach(() => {
  vi.clearAllMocks()
  requireUser.mockResolvedValue({ id: "owner" })
  requireWorkspace.mockResolvedValue({ enabled: true })
  requireBusinessAccess.mockResolvedValue({ role: "owner" })
  findUserByEmail.mockResolvedValue({ id: "u2", email: "finance@example.com", name: "Fin" })
  findUserById.mockResolvedValue({ id: "u3", email: "dev@example.com", name: "Dev" })
  addMember.mockResolvedValue(member)
  listMembers.mockResolvedValue([member])
})

describe("member routes", () => {
  it("resolves an email to the account id before adding the member", async () => {
    const response = await members.POST(post({ email: "finance@example.com", role: "finance" }), params)

    expect(response.status).toBe(201)
    expect(findUserByEmail).toHaveBeenCalledWith("finance@example.com")
    expect(addMember).toHaveBeenCalledWith({
      businessId: "biz_1",
      actor: { kind: "user", id: "owner" },
      userId: "u2",
      role: "finance",
      scope: undefined,
    })
  })

  it("accepts a user id directly", async () => {
    const response = await members.POST(post({ userId: "u3", role: "viewer" }), params)

    expect(response.status).toBe(201)
    expect(findUserById).toHaveBeenCalledWith("u3")
    expect(addMember).toHaveBeenCalledWith(expect.objectContaining({ userId: "u3", role: "viewer" }))
  })

  it("refuses an email with no Atai account", async () => {
    findUserByEmail.mockResolvedValue(null)

    const response = await members.POST(post({ email: "nobody@example.com", role: "viewer" }), params)

    expect(response.status).toBe(422)
    expect(addMember).not.toHaveBeenCalled()
  })

  it("refuses a non-owner before looking up the address", async () => {
    requireBusinessAccess.mockRejectedValue(new AppError("BUSINESS_FORBIDDEN", "Not allowed.", 403))

    const response = await members.POST(post({ email: "finance@example.com", role: "viewer" }), params)

    expect(response.status).toBe(403)
    expect(findUserByEmail).not.toHaveBeenCalled()
    expect(addMember).not.toHaveBeenCalled()
  })

  it("refuses a body that names both an id and an email", async () => {
    const response = await members.POST(post({ userId: "u3", email: "finance@example.com", role: "viewer" }), params)

    expect(response.status).toBe(422)
    expect(addMember).not.toHaveBeenCalled()
  })

  it("returns member rows with their account identity", async () => {
    withMemberIdentities.mockResolvedValue([{ ...member, userEmail: "finance@example.com", userName: "Fin" }])

    const response = await members.GET(new Request("http://localhost/api"), params)
    const body = (await response.json()) as { data: { members: Array<{ userEmail?: string }> } }

    expect(response.status).toBe(200)
    expect(body.data.members[0]?.userEmail).toBe("finance@example.com")
  })
})
