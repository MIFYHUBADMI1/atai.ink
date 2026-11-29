import { beforeEach, describe, expect, it, vi } from "vitest"
import type { MirrorProject } from "@/lib/types/project"
import { isConnectedBusiness } from "@/lib/connected-business/guards"
import { AppError } from "@/lib/errors"

/**
 * Project list route.
 *
 * The list is what the client gates the workspace on, so it must carry
 * `startingPoint`: without it a connected business looks like an app built
 * from scratch and its business sections stay locked.
 */

const { requireUser, listProjects, createProject } = vi.hoisted(() => ({
  requireUser: vi.fn(),
  listProjects: vi.fn(),
  createProject: vi.fn(),
}))

vi.mock("@/lib/auth/session", () => ({ requireUser }))
vi.mock("@/lib/store/store", () => ({ store: { listProjects } }))
vi.mock("@/lib/projects/create-project", () => ({ createUserProject: createProject }))
vi.mock("@/lib/media/project-thumbnail", () => ({ resolveProjectThumbnail: () => undefined }))

const { GET, POST } = await import("./route")

function project(overrides: Partial<MirrorProject> = {}): MirrorProject {
  return {
    id: "p1",
    userId: "u1",
    name: "Bakery",
    state: "created",
    mode: "scratch",
    createdAt: 1,
    updatedAt: 2,
    ...overrides,
  } as MirrorProject
}

beforeEach(() => {
  vi.clearAllMocks()
  requireUser.mockResolvedValue({ id: "u1" })
  createProject.mockResolvedValue({ project: { id: "p2" }, reused: false })
})

describe("GET /api/projects", () => {
  it("returns startingPoint so a connected business is recognisable client-side", async () => {
    listProjects.mockResolvedValue([
      project({ id: "connected", startingPoint: "existing_business" }),
      project({ id: "built" }),
    ])

    const res = await GET()
    const body = (await res.json()) as { data: { projects: Array<{ id: string; startingPoint?: string }> } }

    const connected = body.data.projects.find((p) => p.id === "connected")
    expect(connected?.startingPoint).toBe("existing_business")
    expect(isConnectedBusiness(connected)).toBe(true)

    const built = body.data.projects.find((p) => p.id === "built")
    expect(built?.startingPoint).toBeUndefined()
    expect(isConnectedBusiness(built)).toBe(false)
  })
})

describe("project creation is locked until the email is verified", () => {
  const request = (body: unknown) =>
    new Request("http://localhost/api/projects", { method: "POST", body: JSON.stringify(body) })

  it("refuses POST with EMAIL_NOT_VERIFIED and creates nothing", async () => {
    requireUser.mockRejectedValue(new AppError("EMAIL_NOT_VERIFIED"))

    const response = await POST(request({ name: "A new thing" }))

    expect(response.status).toBe(403)
    expect(await response.json()).toMatchObject({ error: { code: "EMAIL_NOT_VERIFIED" } })
    expect(createProject).not.toHaveBeenCalled()
  })

  it("refuses GET for the same account", async () => {
    requireUser.mockRejectedValue(new AppError("EMAIL_NOT_VERIFIED"))

    const response = await GET()

    expect(response.status).toBe(403)
    expect(listProjects).not.toHaveBeenCalled()
  })

  it("still creates for a verified account", async () => {
    const response = await POST(request({ name: "A new thing" }))

    expect(response.status).toBe(201)
    expect(createProject).toHaveBeenCalledWith("u1", { name: "A new thing" })
  })
})
