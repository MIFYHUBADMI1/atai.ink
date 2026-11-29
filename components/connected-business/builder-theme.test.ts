import { readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"

const BUILDER_FILES = [
  "business-shell.tsx",
  "builder-hero.tsx",
  "builder-sections.tsx",
  "builder-workspace.tsx",
]

describe("builder theme", () => {
  it("uses semantic theme surfaces instead of a page-specific palette", () => {
    for (const file of BUILDER_FILES) {
      const source = readFileSync(new URL(`./${file}`, import.meta.url), "utf8")
      expect(source, file).not.toContain("BUILDER_THEME")
      expect(source, file).not.toMatch(
        /\b(?:bg|text|border|from|via|to)-(?:white|blue-\d|violet-\d|sky-\d|cyan-\d|emerald-\d)/,
      )
    }
  })
})
