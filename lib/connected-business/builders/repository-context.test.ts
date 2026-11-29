import { describe, expect, it, vi } from "vitest"

const { getRepoTree, getReadme, getFileContent } = vi.hoisted(() => ({
  getRepoTree: vi.fn(),
  getReadme: vi.fn(),
  getFileContent: vi.fn(),
}))
vi.mock("@/lib/integrations/github/client", () => ({ getRepoTree, getReadme, getFileContent }))

import { readRepositoryContext, repositoryContextText } from "./repository-context"

describe("readRepositoryContext", () => {
  it("reads targeted files and never includes secret-bearing paths", async () => {
    getRepoTree.mockResolvedValue([
      { path: "README.md" },
      { path: "package.json" },
      { path: "app/page.tsx" },
      { path: ".env.local" },
      { path: "secrets/production.json" },
      { path: "node_modules/left-pad/index.js" },
    ])
    getReadme.mockResolvedValue("# Mira's Cakes\nNext.js storefront")
    getFileContent.mockResolvedValue('{"scripts":{"test":"vitest"}}')

    const context = await readRepositoryContext({
      token: "gh-token",
      owner: "mira",
      repo: "cakes",
      branch: "main",
    })

    expect(context?.files).toEqual(["README.md", "package.json", "app/page.tsx"])
    expect(context?.summary).not.toContain(".env")
    expect(context?.summary).not.toContain("secrets/production")
    expect(context?.summary).not.toContain("node_modules")
    expect(repositoryContextText(context)).toContain("Next.js storefront")
    expect(repositoryContextText(context)).toContain("vitest")
  })

  it("returns null when the repository cannot be read", async () => {
    getRepoTree.mockRejectedValue(new Error("not found"))
    await expect(readRepositoryContext({ token: "t", owner: "a", repo: "b" })).resolves.toBeNull()
  })
})
