import { describe, expect, it } from "vitest"
import { githubBuildContext } from "./github-context"

describe("githubBuildContext", () => {
  it("returns nothing for a project with no imported code", () => {
    expect(githubBuildContext({})).toBeUndefined()
    expect(githubBuildContext({ githubFileTree: "src/" })).toBeUndefined()
  })

  it("says when another language is reference code, not a same-stack continuation", () => {
    const context = githubBuildContext({ githubSnapshot: "print('hi')", githubLanguage: "Python" })
    expect(context).toContain("primarily Python")
    expect(context).toContain("behavioural reference")
  })

  it("does not add the language note for JavaScript or TypeScript repos", () => {
    const context = githubBuildContext({ githubSnapshot: "export {}", githubLanguage: "TypeScript" })
    expect(context).not.toContain("behavioural reference")
  })

  it("puts the repository structure before the key files", () => {
    const context = githubBuildContext({
      githubFileTree: "src/\n  app.ts",
      githubSnapshot: "--- src/app.ts ---\nexport {}",
    })
    expect(context).toContain("Repository structure:")
    expect(context).toContain("src/\n  app.ts")
    expect(context.indexOf("Repository structure")).toBeLessThan(context.indexOf("Key files:"))
    expect(context).toContain("--- src/app.ts ---")
  })
})
