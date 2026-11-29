import { beforeEach, describe, expect, it, vi } from "vitest"

const h = vi.hoisted(() => ({
  user: vi.fn(),
  project: vi.fn(),
  mode: vi.fn(),
  redirect: vi.fn(),
  notFound: vi.fn(),
}))

vi.mock("next/navigation", () => ({ redirect: h.redirect, notFound: h.notFound }))
vi.mock("@/lib/auth/session", () => ({ getCurrentUser: h.user }))
vi.mock("@/lib/store/store", () => ({ store: { getProject: h.project } }))
vi.mock("@/lib/connected-business/surface", () => ({ workspaceModeOf: h.mode }))

import BuildWorkspaceLayout from "./layout"

const params = { params: Promise.resolve({ projectId: "p1" }) }

beforeEach(() => {
  vi.clearAllMocks()
  h.user.mockResolvedValue({ id: "u1" })
  h.project.mockResolvedValue({ id: "p1", userId: "u1" })
  h.mode.mockReturnValue("build")
  h.redirect.mockImplementation((url: string) => {
    throw new Error(`redirect:${url}`)
  })
})

describe("build workspace layout", () => {
  it("renders build pages for a build project", async () => {
    await expect(BuildWorkspaceLayout({ children: "page", ...params })).resolves.toBe("page")
  })

  it("redirects a connected project to its business workspace", async () => {
    h.mode.mockReturnValue("operate")
    h.project.mockResolvedValue({ id: "p1", userId: "u1", businessId: "b1" })

    await expect(BuildWorkspaceLayout({ children: "page", ...params })).rejects.toThrow("redirect:/business/b1")
  })

  it("sends an unlinked connected project to the bridge that creates the business", async () => {
    h.mode.mockReturnValue("operate")

    await expect(BuildWorkspaceLayout({ children: "page", ...params })).rejects.toThrow(
      "redirect:/project/p1/business",
    )
  })
})
